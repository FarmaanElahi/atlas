import { isEntryFill, type Trade, type TradeFill } from "./trade";

export type ChartMarkerRole = "entry" | "exit";

export interface ChartMarker {
  /** The fill this marker points at; useful for tests and dedupe. */
  fillId: string;
  /** Seconds, as the host time axis expects. */
  time: number;
  price: number;
  quantity: number;
  side: TradeFill["side"];
  role: ChartMarkerRole;
  color: string;
  /** Shown beside the arrow: price, side, and quantity. */
  text: string;
  tooltip: string;
}

const BUY_COLOR = "#26a69a";
const SELL_COLOR = "#ef5350";
const MIN_PAD_MS = 5 * 60 * 1000;
const MAX_PAD_MS = 24 * 60 * 60 * 1000;

function formatNumber(value: number): string {
  return value.toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

/**
 * One marker per fill. The arrow follows the fill side, so a short trade needs
 * no special case: its entry sells point down and its exit buys point up.
 */
export function markersForTrade(trade: Trade): ChartMarker[] {
  return trade.fills.map((fill) => {
    const role = isEntryFill(trade.direction, fill) ? "entry" : "exit";
    const side = fill.side === "buy" ? "Buy" : "Sell";

    return {
      fillId: fill.id,
      time: Math.floor(fill.at / 1000),
      price: fill.price,
      quantity: fill.quantity,
      side: fill.side,
      role,
      color: fill.side === "buy" ? BUY_COLOR : SELL_COLOR,
      text: `${side} ${formatNumber(fill.quantity)} at ${formatNumber(fill.price)}`,
      tooltip: `${role === "entry" ? "Entry" : "Exit"} · ${side} ${formatNumber(fill.quantity)} at ${formatNumber(fill.price)}`,
    };
  });
}

/** A marker window with breathing room, in seconds. */
export function rangeForMarkers(
  markers: readonly ChartMarker[],
): { from: number; to: number } | null {
  if (markers.length === 0) return null;

  const times = markers.map((marker) => marker.time * 1000);
  const first = Math.min(...times);
  const last = Math.max(...times);
  const pad = Math.min(Math.max((last - first) * 0.1, MIN_PAD_MS), MAX_PAD_MS);

  return {
    from: Math.floor((first - pad) / 1000),
    to: Math.ceil((last + pad) / 1000),
  };
}

export function rangeForTrade(trade: Trade): { from: number; to: number } | null {
  return rangeForMarkers(markersForTrade(trade));
}
