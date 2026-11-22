import type { ChartApi, ExecutionShapeApi } from "@atlas/types/chart";
import { markersForTrade, rangeForMarkers, type ChartMarker } from "./chart-markers";
import type { Trade } from "./trade";

export type FocusResult = "drawn" | "cleared" | "unsupported";

type Selection =
  | { kind: "trade"; tradeId: string }
  | { kind: "fill"; tradeId: string; fillId: string }
  | { kind: "fills"; tradeId: string; fillIds: string[] };

/**
 * Execution shapes Atlas created. Kept module-wide because one page owns one
 * chart and these markers are never part of the saved selection.
 */
let owned: ExecutionShapeApi[] = [];
let selection: Selection | null = null;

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
  selection = null;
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

/** Marks a group of fills, such as every fill in one order leg. */
export async function focusFillsOnChart(
  trade: Trade,
  fillIds: string[],
  options: FocusChartOptions,
): Promise<FocusResult> {
  const wanted = new Set(fillIds);
  const markers = markersForTrade(trade).filter((marker) => wanted.has(marker.fillId));
  if (markers.length === 0) return "unsupported";

  const selected = [...wanted].sort();
  return focus({ kind: "fills", tradeId: trade.id, fillIds: selected }, markers, options);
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

  // A matching click clears, but only when the markers are actually in view.
  // The host jumps the chart on a timeframe change, so a click after that has to
  // redraw rather than clear a set that is already gone.
  if (selection && sameSelection(selection, next) && markersInView(chart, markers)) {
    clearChartMarkers();
    return "cleared";
  }

  if (chart.symbol?.() !== hostSymbol) {
    if (!chart.setSymbol) return "unsupported";
    await chart.setSymbol(hostSymbol);
  }

  clearChartMarkers();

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

  selection = next;

  const range = rangeForMarkers(markers);
  if (range) chart.setVisibleRange(range, { percentRightMargin: 0.08 });

  return "drawn";
}

function markersInView(chart: ChartApi, markers: ChartMarker[]): boolean {
  const range = chart.getVisibleRange?.();
  if (!range || markers.length === 0) return true;

  const first = Math.min(...markers.map((marker) => marker.time));
  const last = Math.max(...markers.map((marker) => marker.time));
  return last >= range.from && first <= range.to;
}

function sameSelection(a: Selection, b: Selection): boolean {
  if (a.tradeId !== b.tradeId) return false;
  if (a.kind === "trade" && b.kind === "trade") return true;
  if (a.kind === "fill" && b.kind === "fill") return a.fillId === b.fillId;
  if (a.kind === "fills" && b.kind === "fills") {
    return a.fillIds.length === b.fillIds.length && a.fillIds.every((id, i) => id === b.fillIds[i]);
  }
  return false;
}
