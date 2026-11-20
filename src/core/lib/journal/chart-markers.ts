import { isEntryFill, type Trade, type TradeFill } from "./trade";

export type ChartMarkerRole = "entry" | "exit";

export interface ChartMarker {
  /** The fill this marker points at; useful for tests and dedupe. */
  fillId: string;
  /** Seconds, as the host time axis expects. */
  time: number;
  price: number;
  side: TradeFill["side"];
  role: ChartMarkerRole;
  shape: "arrow_up" | "arrow_down";
  color: string;
  text: string;
}

const BUY_COLOR = "#26a69a";
const SELL_COLOR = "#ef5350";
const MIN_PAD_MS = 5 * 60 * 1000;
const MAX_PAD_MS = 24 * 60 * 60 * 1000;

/**
 * One marker per fill. The arrow follows the fill side, so a short trade needs
 * no special case: its entry sells point down and its exit buys point up.
 */
export function markersForTrade(trade: Trade): ChartMarker[] {
  return trade.fills.map((fill) => {
    const role = isEntryFill(trade.direction, fill) ? "entry" : "exit";
    return {
      fillId: fill.id,
      time: Math.floor(fill.at / 1000),
      price: fill.price,
      side: fill.side,
      role,
      shape: fill.side === "buy" ? "arrow_up" : "arrow_down",
      color: fill.side === "buy" ? BUY_COLOR : SELL_COLOR,
      text: role === "entry" ? "E" : "X",
    };
  });
}

/** A trade window with breathing room, in seconds. */
export function rangeForTrade(trade: Trade): { from: number; to: number } | null {
  if (trade.fills.length === 0) return null;

  const times = trade.fills.map((fill) => fill.at);
  const first = Math.min(...times);
  const last = Math.max(...times);
  const pad = Math.min(Math.max((last - first) * 0.1, MIN_PAD_MS), MAX_PAD_MS);

  return {
    from: Math.floor((first - pad) / 1000),
    to: Math.ceil((last + pad) / 1000),
  };
}
