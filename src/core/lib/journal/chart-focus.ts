import type { ChartApi, ExecutionShapeApi } from "@atlas/types/chart";
import { markersForTrade, rangeForMarkers, type ChartMarker } from "./chart-markers";
import type { Trade } from "./trade";

export type FocusResult = "drawn" | "cleared" | "unsupported";

type Selection =
  { kind: "trade"; tradeId: string } | { kind: "fill"; tradeId: string; fillId: string };

/**
 * Execution shapes Atlas created. Kept module-wide because one page owns one
 * chart and these markers are never part of the saved selection.
 */
let owned: ExecutionShapeApi[] = [];
let selection: Selection | null = null;
/** What is showing now, so an interval change can redraw it. */
let activeMarkers: ChartMarker[] = [];
let intervalWatch: { chart: ChartApi; stop: () => void } | null = null;

export function clearChartMarkers(): void {
  stopIntervalWatch();
  removeShapes();
  selection = null;
  activeMarkers = [];
}

/** Nothing is showing, so the interval listener must not outlive the markers. */
function stopIntervalWatch(): void {
  intervalWatch?.stop();
  intervalWatch = null;
}

function removeShapes(): void {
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

/** Marks every fill of the trade. A second click on the same trade clears it. */
export async function focusTradeOnChart(
  trade: Trade,
  options: FocusChartOptions,
): Promise<FocusResult> {
  return focus({ kind: "trade", tradeId: trade.id }, markersForTrade(trade), options);
}

/** Marks one fill. A second click on the same fill clears everything. */
export async function focusFillOnChart(
  trade: Trade,
  fillId: string,
  options: FocusChartOptions,
): Promise<FocusResult> {
  const markers = markersForTrade(trade).filter((marker) => marker.fillId === fillId);
  if (markers.length === 0) return "unsupported";

  return focus({ kind: "fill", tradeId: trade.id, fillId }, markers, options);
}

/**
 * One path for every draw command: it clears whatever is on the chart, then
 * draws the requested markers. A repeated command clears instead of redrawing.
 */
async function focus(
  next: Selection,
  markers: ChartMarker[],
  { chart, hostSymbol }: FocusChartOptions,
): Promise<FocusResult> {
  const create = chart.createExecutionShape;
  if (!create || !chart.setVisibleRange) return "unsupported";

  if (selection && sameSelection(selection, next)) {
    clearChartMarkers();
    return "cleared";
  }

  if (chart.symbol?.() !== hostSymbol) {
    if (!chart.setSymbol) return "unsupported";
    const loaded = nextDataLoad(chart);
    await chart.setSymbol(hostSymbol);
    await loaded;
  }

  clearChartMarkers();
  await drawShapes(chart, create, markers);

  selection = next;
  activeMarkers = markers;
  watchIntervals(chart, create);

  const range = rangeForMarkers(markers);
  if (range) frame(chart, markers, range);

  return "drawn";
}

async function drawShapes(
  chart: ChartApi,
  create: NonNullable<ChartApi["createExecutionShape"]>,
  markers: ChartMarker[],
): Promise<void> {
  removeShapes();

  for (const marker of markers) {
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
}

/**
 * The host drops execution shapes when the interval changes. Redraw the current
 * selection against the new bars, keeping its exact fill timestamps.
 */
function watchIntervals(
  chart: ChartApi,
  create: NonNullable<ChartApi["createExecutionShape"]>,
): void {
  if (intervalWatch?.chart === chart) return;
  stopIntervalWatch();

  const subscription = chart.onIntervalChanged?.();
  const subscribe = subscription?.subscribe;
  if (!subscription || !subscribe) {
    intervalWatch = null;
    return;
  }

  const redraw = () => {
    if (activeMarkers.length === 0) return;

    // The host also jumps the view to the latest bars on an interval change, so
    // redraw and frame again; otherwise the shapes sit off-screen.
    void drawShapes(chart, create, activeMarkers).then(() => {
      const range = rangeForMarkers(activeMarkers);
      if (range) frame(chart, activeMarkers, range);
    });
  };

  subscribe.call(subscription, null, redraw);
  intervalWatch = {
    chart,
    stop: () => {
      try {
        subscription.unsubscribe?.(null, redraw);
      } catch {
        // The host already closed the subscription with the chart teardown.
      }
    },
  };
}

function sameSelection(a: Selection, b: Selection): boolean {
  if (a.tradeId !== b.tradeId) return false;
  if (a.kind === "trade" && b.kind === "trade") return true;
  return a.kind === "fill" && b.kind === "fill" && a.fillId === b.fillId;
}

/**
 * Frames the markers once the host has settled on a range. A short request is
 * clamped to a minimum bar count, which can leave the first shape flush against
 * the left edge where its label is clipped, so the settled range is nudged
 * earlier until the markers sit inside.
 */
function frame(chart: ChartApi, markers: ChartMarker[], range: { from: number; to: number }): void {
  const subscription = chart.onVisibleRangeChanged?.();
  const subscribe = subscription?.subscribe;

  const adjust = () => {
    const actual = chart.getVisibleRange?.();
    if (!actual) return;
    const shift = shiftEarlier(actual, markers);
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
  // One-shot guard: a range that does not change fires no event.
  guard.timer = setTimeout(done, 3000);
}

function shiftEarlier(actual: { from: number; to: number }, markers: ChartMarker[]): number {
  const times = markers.map((marker) => marker.time);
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
