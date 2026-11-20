import type { ChartApi } from "@atlas/types/chart";
import { markersForTrade, rangeForTrade } from "./chart-markers";
import type { Trade } from "./trade";

/**
 * Entity ids Atlas created. Kept module-wide because one page owns one chart and
 * these markers are never part of the saved layout.
 */
let owned: string[] = [];

export function clearChartMarkers(chart: ChartApi | null | undefined): void {
  const remove = chart?.removeEntity;
  if (!remove) {
    owned = [];
    return;
  }

  for (const id of owned) {
    try {
      remove.call(chart, id);
    } catch (cause) {
      // The host may have already dropped the entity with a layout reload.
      console.warn("[atlas:journal] Could not remove a chart marker", cause);
    }
  }
  owned = [];
}

export interface FocusChartOptions {
  chart: ChartApi;
  hostSymbol: string;
}

/**
 * Draws a trade's fills on the active chart, switching the symbol when needed.
 * Returns false when the host chart exposes no shape API.
 */
export async function focusTradeOnChart(
  trade: Trade,
  { chart, hostSymbol }: FocusChartOptions,
): Promise<boolean> {
  if (!chart.createShape || !chart.setVisibleRange) return false;

  if (chart.symbol?.() !== hostSymbol) {
    if (!chart.setSymbol) return false;
    const loaded = nextDataLoad(chart);
    await chart.setSymbol(hostSymbol);
    await loaded;
  }

  clearChartMarkers(chart);

  for (const marker of markersForTrade(trade)) {
    try {
      const id = chart.createShape(
        { time: marker.time, price: marker.price },
        {
          shape: marker.shape,
          text: marker.text,
          overrides: { color: marker.color },
          lock: true,
          disableSelection: true,
          disableSave: true,
          zOrder: "top",
        },
      );
      if (id) owned.push(id);
    } catch (cause) {
      console.warn("[atlas:journal] Could not draw a chart marker", cause);
    }
  }

  const range = rangeForTrade(trade);
  if (range) chart.setVisibleRange(range, { percentRightMargin: 0.08 });

  return true;
}

/**
 * Waits for the next data load after a symbol switch. A cached symbol may never
 * fire the event, so a one-shot guard keeps the click from hanging.
 */
function nextDataLoad(chart: ChartApi): Promise<void> {
  const subscription = chart.onDataLoaded?.();
  const subscribe = subscription?.subscribe;
  if (!subscription || !subscribe) return Promise.resolve();

  return new Promise((resolve) => {
    let settled = false;
    const guard: { timer?: ReturnType<typeof setTimeout> } = {};

    const done = () => {
      if (settled) return;
      settled = true;
      clearTimeout(guard.timer);
      try {
        subscription.unsubscribe?.(null, done);
      } catch {
        // The host already closed the subscription with the symbol change.
      }
      resolve();
    };

    subscribe.call(subscription, null, done);
    guard.timer = setTimeout(done, 3000);
  });
}
