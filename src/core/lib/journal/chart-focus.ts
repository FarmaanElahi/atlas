import type { ChartApi, ExecutionShapeApi } from "@atlas/types/chart";
import { markersForTrade, rangeForTrade } from "./chart-markers";
import type { Trade } from "./trade";

/**
 * Execution shapes Atlas created. Kept module-wide because one page owns one
 * chart and these markers are never part of the saved selection.
 */
let owned: ExecutionShapeApi[] = [];

export function clearChartMarkers(): void {
  for (const shape of owned) {
    try {
      shape.remove();
    } catch (cause) {
      // The host may have dropped the shape with a symbol or layout change.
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
 * Returns false when the host chart exposes no execution-shape API.
 */
export async function focusTradeOnChart(
  trade: Trade,
  { chart, hostSymbol }: FocusChartOptions,
): Promise<boolean> {
  const create = chart.createExecutionShape;
  if (!create || !chart.setVisibleRange) return false;

  if (chart.symbol?.() !== hostSymbol) {
    if (!chart.setSymbol) return false;
    const loaded = nextDataLoad(chart);
    await chart.setSymbol(hostSymbol);
    await loaded;
  }

  clearChartMarkers();

  for (const marker of markersForTrade(trade)) {
    try {
      const shape = await create.call(chart);
      shape.setText(marker.text);
      shape.setTooltip(marker.tooltip);
      shape.setTextColor(marker.color);
      shape.setArrowColor(marker.color);
      shape.setDirection(marker.side);
      shape.setTime(marker.time);
      shape.setPrice(marker.price);
      shape.setArrowHeight(32);
      shape.setArrowSpacing(10);
      owned.push(shape);
    } catch (cause) {
      console.warn("[atlas:journal] Could not draw a chart marker", cause);
    }
  }

  const range = rangeForTrade(trade);
  if (range) frameTrade(chart, trade, range);

  return true;
}

/**
 * Frames the trade once the host has settled on a range. A short request is
 * clamped to a minimum bar count, which can leave the first shape flush against
 * the left edge where its label is clipped, so the settled range is nudged
 * earlier until the fills sit inside.
 */
function frameTrade(chart: ChartApi, trade: Trade, range: { from: number; to: number }): void {
  const subscription = chart.onVisibleRangeChanged?.();
  const subscribe = subscription?.subscribe;

  const adjust = () => {
    const actual = chart.getVisibleRange?.();
    if (!actual) return;
    const shift = shiftEarlier(actual, trade);
    if (shift > 0) {
      chart.setVisibleRange?.({ from: actual.from - shift, to: actual.to - shift });
    }
  };

  if (!subscription || !subscribe) {
    chart.setVisibleRange?.(range, { percentRightMargin: 0.08 });
    adjust();
    return;
  }

  let settled = false;
  const guard: { timer?: ReturnType<typeof setTimeout> } = {};

  const done = () => {
    if (settled) return;
    settled = true;
    clearTimeout(guard.timer);
    try {
      subscription.unsubscribe?.(null, done);
    } catch {
      // The host already closed the subscription with the last range change.
    }
    adjust();
  };

  subscribe.call(subscription, null, done);
  chart.setVisibleRange?.(range, { percentRightMargin: 0.08 });
  guard.timer = setTimeout(done, 3000);
}

function shiftEarlier(actual: { from: number; to: number }, trade: Trade): number {
  const times = trade.fills.map((fill) => Math.floor(fill.at / 1000));
  const first = Math.min(...times);
  const last = Math.max(...times);
  const span = actual.to - actual.from;
  if (span <= 0) return 0;

  const wanted = span * 0.25;
  const leftGap = first - actual.from;
  if (leftGap >= wanted) return 0;

  const rightGap = actual.to - last;
  return Math.min(wanted - leftGap, Math.max(0, rightGap - span * 0.1));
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
