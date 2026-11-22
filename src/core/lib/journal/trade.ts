import type { PlatformSymbol } from "../earnings/types";

export type Direction = "long" | "short";
export type FillSide = "buy" | "sell";
export type TradeStatus = "open" | "win" | "loss" | "breakeven";
export type TradeSource = "manual" | "imported";

export type { PlatformSymbol };

export interface TradeFill {
  id: string;
  side: FillSide;
  quantity: number;
  price: number;
  at: number;
  fee: number;
  /** Ledger rows this fill came from. Empty for hand-written fills. */
  executionIds: string[];
}

/**
 * The journal primitive. Stored as written by the trader; no account field,
 * because an account owns executions, not trades.
 */
export interface Trade {
  id: string;
  journalId: string;
  symbol: PlatformSymbol;
  direction: Direction;
  source: TradeSource;
  /** The account its fills came from. Null for hand-written trades. */
  accountId: string | null;
  /**
   * Entry cost the exits consumed, when the matcher computed it. Absent on
   * manual trades, which derive their cost from the fills.
   */
  realizedCost?: number;
  fills: TradeFill[];
  notes: string;
  tags: string[];
  stopLoss: number | null;
  target: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface TradeInput {
  symbol: PlatformSymbol;
  direction: Direction;
  fills: TradeFill[];
  notes: string;
  tags: string[];
  stopLoss: number | null;
  target: number | null;
}

export interface TradeSummary {
  trade: Trade;
  entryQuantity: number;
  exitQuantity: number;
  openQuantity: number;
  avgEntryPrice: number;
  avgExitPrice: number | null;
  openedAt: number;
  closedAt: number | null;
  durationMs: number | null;
  grossPnl: number;
  /** Fees realised on the closed quantity, with entry fees prorated. */
  fees: number;
  /** Realised on the closed quantity. */
  netPnl: number;
  /** Open quantity marked to the supplied price. Null when no price is known. */
  unrealizedPnl: number | null;
  /** The price used for unrealised, when one was supplied. */
  lastPrice: number | null;
  returnPct: number;
  rMultiple: number | null;
  status: TradeStatus;
}

export type TradeSortField =
  "openedAt" | "symbol" | "direction" | "netPnl" | "returnPct" | "durationMs";

export interface TradeListQuery {
  direction?: Direction;
  status?: TradeStatus;
  /** Case-insensitive match on the trading symbol. */
  symbol?: string;
  tag?: string;
  limit?: number;
  offset?: number;
  sort?: { field: TradeSortField; descending: boolean };
}

export interface TradeTotals {
  /** Realised across every trade in the filter. */
  netPnl: number;
  /** Marked across open trades that have a price. */
  unrealizedPnl: number;
  count: number;
  winRate: number;
  avgWin: number;
  avgLoss: number;
  totalR: number;
}

export interface TradePage {
  trades: TradeSummary[];
  totals: TradeTotals;
  total: number;
}

const EPSILON = 1e-9;

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function openingSide(direction: Direction): FillSide {
  return direction === "long" ? "buy" : "sell";
}

export function isEntryFill(direction: Direction, fill: TradeFill): boolean {
  return fill.side === openingSide(direction);
}

export function entryFills(trade: Trade): TradeFill[] {
  return trade.fills.filter((fill) => isEntryFill(trade.direction, fill));
}

export function exitFills(trade: Trade): TradeFill[] {
  return trade.fills.filter((fill) => !isEntryFill(trade.direction, fill));
}

function sumQuantity(fills: readonly TradeFill[]): number {
  return fills.reduce((total, fill) => total + fill.quantity, 0);
}

function sumValue(fills: readonly TradeFill[]): number {
  return fills.reduce((total, fill) => total + fill.quantity * fill.price, 0);
}

function latestFillAt(trade: Trade): number {
  return trade.fills.reduce((latest, fill) => Math.max(latest, fill.at), 0);
}

function earliestFillAt(trade: Trade): number {
  return trade.fills.reduce(
    (earliest, fill) => Math.min(earliest, fill.at),
    Number.POSITIVE_INFINITY,
  );
}

/**
 * Entry and exit are roles, so they are derived from the direction instead of
 * stored. That is why a trade cannot contain a contradiction such as a long
 * with two entries and no exits.
 */
export function summarizeTrade(trade: Trade, lastPrice: number | null = null): TradeSummary {
  const entries = entryFills(trade);
  const exits = exitFills(trade);

  const entryQuantity = sumQuantity(entries);
  const exitQuantity = sumQuantity(exits);
  const closedQuantity = Math.min(entryQuantity, exitQuantity);
  const openQuantity = Math.max(0, entryQuantity - exitQuantity);

  const entryValue = sumValue(entries);
  const exitValue = sumValue(exits);
  const avgEntryPrice = entryQuantity > 0 ? entryValue / entryQuantity : 0;
  const avgExitPrice = exitQuantity > 0 ? exitValue / exitQuantity : null;

  const sign = trade.direction === "long" ? 1 : -1;
  const closedEntryValue = trade.realizedCost ?? avgEntryPrice * closedQuantity;
  const grossPnl = (exitValue - closedEntryValue) * sign;
  // Only fees attached to the closed quantity are realised. Entry fees on an
  // open remainder stay unrealised with that remainder.
  const entryFees = entries.reduce((total, fill) => total + fill.fee, 0);
  const exitFees = exits.reduce((total, fill) => total + fill.fee, 0);
  const fees =
    entryQuantity > EPSILON ? entryFees * (closedQuantity / entryQuantity) + exitFees : 0;
  const netPnl = grossPnl - fees;

  const returnPct = closedEntryValue > EPSILON ? (netPnl / closedEntryValue) * 100 : 0;

  let rMultiple: number | null = null;
  if (trade.stopLoss !== null && closedQuantity > EPSILON) {
    const risk = Math.abs(avgEntryPrice - trade.stopLoss) * closedQuantity;
    if (risk > EPSILON) rMultiple = netPnl / risk;
  }

  const openedAt = earliestFillAt(trade);
  const lastFillAt = latestFillAt(trade);
  const isOpen = openQuantity > EPSILON;
  const closedAt = isOpen ? null : lastFillAt;

  let status: TradeStatus = "open";
  if (!isOpen) {
    if (netPnl > 0) status = "win";
    else if (netPnl < 0) status = "loss";
    else status = "breakeven";
  }

  const openQty = round(openQuantity, 6);
  const unrealizedPnl =
    lastPrice !== null && openQty > 0
      ? round((lastPrice - avgEntryPrice) * openQty * sign, 2)
      : null;

  return {
    trade,
    entryQuantity: round(entryQuantity, 6),
    exitQuantity: round(exitQuantity, 6),
    openQuantity: round(openQuantity, 6),
    avgEntryPrice: round(avgEntryPrice, 4),
    avgExitPrice: avgExitPrice === null ? null : round(avgExitPrice, 4),
    openedAt,
    closedAt,
    durationMs: closedAt === null ? null : closedAt - openedAt,
    grossPnl: round(grossPnl, 2),
    fees: round(fees, 2),
    netPnl: round(netPnl, 2),
    unrealizedPnl,
    lastPrice,
    returnPct: round(returnPct, 4),
    rMultiple: rMultiple === null ? null : round(rMultiple, 2),
    status,
  };
}

export function summarizeTrades(trades: readonly Trade[]): TradeTotals {
  return totalsOf(trades.map((trade) => summarizeTrade(trade)));
}

/** Closed trades belong to the period they closed in; open trades by opening. */
export function isTradeInRange(
  summary: TradeSummary,
  since: number | null,
  until: number | null,
): boolean {
  const at = summary.closedAt ?? summary.openedAt;
  if (since !== null && at < since) return false;
  if (until !== null && at > until) return false;
  return true;
}

/** Mark-to-market P&L for the open quantity at one price. */
export function markToMarket(summary: TradeSummary, price: number): number | null {
  if (summary.openQuantity <= EPSILON || !Number.isFinite(price)) return null;
  const sign = summary.trade.direction === "long" ? 1 : -1;
  return round((price - summary.avgEntryPrice) * summary.openQuantity * sign, 2);
}

export interface OrderLeg {
  /** Stable grouping key. Imported fills use their order id. */
  key: string;
  /** Broker order id for imported fills; null for hand-written fills. */
  orderId: string | null;
  side: FillSide;
  quantity: number;
  value: number;
  fills: number;
  at: number;
  fillIds: string[];
}

/**
 * Consolidates fills that share an order id. Imported fills already carry the
 * order id as their fill id; manual fills are unique and stay one leg each.
 */
export function orderLegs(summary: TradeSummary): OrderLeg[] {
  const legs = new Map<string, OrderLeg>();

  for (const fill of summary.trade.fills) {
    const key = fill.id.endsWith("-open") ? fill.id.slice(0, -5) : fill.id;
    const existing = legs.get(key);
    if (existing) {
      existing.quantity += fill.quantity;
      existing.value += fill.quantity * fill.price;
      existing.fills += 1;
      existing.at = Math.min(existing.at, fill.at);
      existing.fillIds.push(fill.id);
      continue;
    }

    const orderId = summary.trade.source === "imported" ? (key.split("|").pop() ?? key) : null;
    legs.set(key, {
      key,
      orderId,
      side: fill.side,
      quantity: fill.quantity,
      value: fill.quantity * fill.price,
      fills: 1,
      at: fill.at,
      fillIds: [fill.id],
    });
  }

  return [...legs.values()].sort((a, b) => a.at - b.at || a.key.localeCompare(b.key));
}

export function totalsOf(summaries: readonly TradeSummary[]): TradeTotals {
  let netPnl = 0;
  let unrealizedPnl = 0;
  let closed = 0;
  let wins = 0;
  let losses = 0;
  let winTotal = 0;
  let lossTotal = 0;
  let totalR = 0;

  for (const summary of summaries) {
    netPnl += summary.netPnl;
    if (summary.unrealizedPnl !== null) unrealizedPnl += summary.unrealizedPnl;
    if (summary.rMultiple !== null) totalR += summary.rMultiple;

    if (summary.status === "open") continue;
    closed += 1;

    if (summary.status === "win") {
      wins += 1;
      winTotal += summary.netPnl;
    } else if (summary.status === "loss") {
      losses += 1;
      lossTotal += summary.netPnl;
    }
  }

  return {
    netPnl: round(netPnl, 2),
    unrealizedPnl: round(unrealizedPnl, 2),
    count: summaries.length,
    winRate: closed > 0 ? round((wins / closed) * 100, 2) : 0,
    avgWin: wins > 0 ? round(winTotal / wins, 2) : 0,
    avgLoss: losses > 0 ? round(lossTotal / losses, 2) : 0,
    totalR: round(totalR, 2),
  };
}

/** Returns a message when the draft cannot be saved, otherwise null. */
export function validateTrade(input: TradeInput): string | null {
  if (input.fills.length === 0) return "A trade needs at least one fill.";

  for (const fill of input.fills) {
    if (!Number.isFinite(fill.quantity) || fill.quantity <= 0) {
      return "Every fill needs a quantity above zero.";
    }
    if (!Number.isFinite(fill.price) || fill.price < 0) {
      return "Every fill needs a price.";
    }
    if (!Number.isFinite(fill.at) || fill.at <= 0) {
      return "Every fill needs a date and time.";
    }
  }

  const entries = input.fills.filter((fill) => fill.side === openingSide(input.direction));
  const exits = input.fills.filter((fill) => fill.side !== openingSide(input.direction));

  if (sumQuantity(exits) > sumQuantity(entries) + EPSILON) {
    return "Exits cannot exceed entries.";
  }

  return null;
}

/** Presentation warning; saving is still allowed. */
export function stopSideWarning(input: TradeInput): string | null {
  if (input.stopLoss === null || input.fills.length === 0) return null;

  const entries = input.fills.filter((fill) => fill.side === openingSide(input.direction));
  const quantity = sumQuantity(entries);
  if (quantity <= EPSILON) return null;

  const average = sumValue(entries) / quantity;
  if (input.direction === "long" && input.stopLoss >= average) {
    return "The stop is at or above the average entry for a long.";
  }
  if (input.direction === "short" && input.stopLoss <= average) {
    return "The stop is at or below the average entry for a short.";
  }
  return null;
}

export function emptyTradeInput(): TradeInput {
  return {
    symbol: { exchange: "NSE", tradingSymbol: "" },
    direction: "long",
    fills: [],
    notes: "",
    tags: [],
    stopLoss: null,
    target: null,
  };
}
