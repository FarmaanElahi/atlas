import type { CapitalEntry } from "./capital";
import type { TradeSummary } from "./trade";

/**
 * The NAV engine. Cash flows move units, never NAV; trading results and
 * charges move NAV. That is what makes deposits and withdrawals neutral to the
 * return number while the portfolio value still changes.
 *
 * NAV starts at 100 on the first funding entry. A deposit issues units at the
 * current NAV, a withdrawal redeems them, and a charge or carried-forward P&L
 * changes equity without changing the unit count.
 */

const BASE_NAV = 100;
const EPSILON = 1e-9;
const YEAR_MS = 365 * 24 * 60 * 60 * 1000;
/** Annualising a few days of flows produces meaningless numbers. */
const MIN_XIRR_SPAN_MS = 30 * 24 * 60 * 60 * 1000;

interface CashFlow {
  at: number;
  amount: number;
}

export interface TradePerformance {
  capitalAtEntry: number;
  peakPositionValue: number;
  /** Peak position value as a share of capital at entry. */
  allocationPct: number;
  /** Realised net P&L as a share of capital at entry. */
  rocPct: number;
}

export interface CapitalTotals {
  startingCapital: number;
  currentCapital: number;
  nav: number;
  returnPct: number;
  totalDeposits: number;
  totalWithdrawals: number;
  netInflows: number;
  grossPnl: number;
  tradeFees: number;
  capitalCharges: number;
  totalCharges: number;
  carriedForwardPnl: number;
  netPnl: number;
  peakNav: number;
  maxDrawdownPct: number;
  currentDrawdownPct: number;
  /** Annual money-weighted return. Null when the flows cannot solve. */
  xirrPct: number | null;
}

export interface CapitalPeriod {
  startingCapital: number;
  endingCapital: number;
  startingNav: number;
  endingNav: number;
  returnPct: number;
  /** Gross P&L as a share of starting capital. Includes carried-forward P&L. */
  grossReturnPct: number;
  netInflows: number;
  grossPnl: number;
  carriedForwardPnl: number;
  charges: number;
  netPnl: number;
  drawdownPct: number;
  closedTrades: number;
  winningTrades: number;
  losingTrades: number;
  winRate: number;
  /** Annual money-weighted return for the period. */
  xirrPct: number | null;
}

export interface CapitalSummary {
  /** False until at least one capital entry exists. */
  hasCapital: boolean;
  allTime: CapitalTotals;
  period: CapitalPeriod;
  tradeMetrics: Record<string, TradePerformance>;
}

export interface PerformanceInput {
  entries: readonly CapitalEntry[];
  trades: readonly TradeSummary[];
  /** Period start in epoch milliseconds. Null or absent means all time. */
  since?: number | null;
  /** Period end in epoch milliseconds. Defaults to now and never exceeds it. */
  until?: number;
  now?: number;
}

interface Snapshot {
  at: number;
  capital: number;
  nav: number;
}

type TimelineItem =
  | { kind: "capital"; entry: CapitalEntry; at: number }
  | { kind: "trade_open"; summary: TradeSummary; at: number }
  | { kind: "trade_close"; summary: TradeSummary; at: number };

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function safeNav(capital: number, units: number): number {
  if (units <= EPSILON) return BASE_NAV;
  return Math.max(0, capital) / units;
}

function zeroSummary(): CapitalSummary {
  return {
    hasCapital: false,
    allTime: {
      startingCapital: 0,
      currentCapital: 0,
      nav: BASE_NAV,
      returnPct: 0,
      totalDeposits: 0,
      totalWithdrawals: 0,
      netInflows: 0,
      grossPnl: 0,
      tradeFees: 0,
      capitalCharges: 0,
      totalCharges: 0,
      carriedForwardPnl: 0,
      netPnl: 0,
      peakNav: BASE_NAV,
      maxDrawdownPct: 0,
      currentDrawdownPct: 0,
      xirrPct: null,
    },
    period: {
      startingCapital: 0,
      endingCapital: 0,
      startingNav: BASE_NAV,
      endingNav: BASE_NAV,
      returnPct: 0,
      grossReturnPct: 0,
      netInflows: 0,
      grossPnl: 0,
      carriedForwardPnl: 0,
      charges: 0,
      netPnl: 0,
      drawdownPct: 0,
      closedTrades: 0,
      winningTrades: 0,
      losingTrades: 0,
      winRate: 0,
      xirrPct: null,
    },
    tradeMetrics: {},
  };
}

/**
 * Peak capital committed to a trade, not the sum of every buy. Scaling in and
 * out repeatedly must not inflate the allocation.
 */
function peakPositionValue(summary: TradeSummary): number {
  const fills = [...summary.trade.fills].sort((a, b) => a.at - b.at);
  const isLong = summary.trade.direction === "long";

  let quantity = 0;
  let basis = 0;
  let peak = 0;

  for (const fill of fills) {
    const opens = isLong ? fill.side === "buy" : fill.side === "sell";
    if (opens) {
      quantity += fill.quantity;
      basis += fill.quantity * fill.price;
    } else if (quantity > EPSILON) {
      const average = basis / quantity;
      const closed = Math.min(quantity, fill.quantity);
      quantity -= closed;
      basis = Math.max(0, basis - closed * average);
    }
    peak = Math.max(peak, basis);
  }

  if (peak > EPSILON) return peak;
  return summary.entryQuantity * summary.avgEntryPrice;
}

function drawdownFrom(peak: number, value: number): number {
  if (peak <= EPSILON) return 0;
  return Math.max(0, ((peak - value) / peak) * 100);
}

function npv(rate: number, flows: readonly CashFlow[], origin: number): number {
  let total = 0;
  for (const flow of flows) {
    total += flow.amount / Math.pow(1 + rate, (flow.at - origin) / YEAR_MS);
  }
  return total;
}

function npvDerivative(rate: number, flows: readonly CashFlow[], origin: number): number {
  let total = 0;
  for (const flow of flows) {
    if (flow.at === origin) continue;
    const years = (flow.at - origin) / YEAR_MS;
    total -= (years * flow.amount) / Math.pow(1 + rate, years + 1);
  }
  return total;
}

/**
 * Annual money-weighted return. Deposits are negative flows, withdrawals are
 * positive, and the closing equity is the final positive flow.
 */
export function xirr(flows: readonly CashFlow[]): number | null {
  const sorted = flows
    .filter((flow) => Number.isFinite(flow.at) && Number.isFinite(flow.amount))
    .sort((a, b) => a.at - b.at);
  if (sorted.length < 2) return null;

  const hasNegative = sorted.some((flow) => flow.amount < 0);
  const hasPositive = sorted.some((flow) => flow.amount > 0);
  if (!hasNegative || !hasPositive) return null;

  const origin = sorted[0]?.at ?? 0;
  if (new Set(sorted.map((flow) => flow.at)).size < 2) return null;
  const last = sorted[sorted.length - 1]?.at ?? origin;
  // An annual rate needs a meaningful horizon, not an afternoon.
  if (last - origin < MIN_XIRR_SPAN_MS) return null;

  let rate = 0.1;
  for (let step = 0; step < 80; step += 1) {
    const value = npv(rate, sorted, origin);
    if (Math.abs(value) < 1e-7) return rate * 100;

    const slope = npvDerivative(rate, sorted, origin);
    if (!Number.isFinite(slope) || Math.abs(slope) < 1e-12) break;

    const next = rate - value / slope;
    if (!Number.isFinite(next) || next <= -0.999_999) break;
    if (Math.abs(next - rate) < 1e-10) return next * 100;
    rate = next;
  }

  // Bisection fallback. The bracket is widened rather than guessed.
  let low = -0.999_999;
  let high = 1;
  let lowValue = npv(low, sorted, origin);
  let highValue = npv(high, sorted, origin);

  if (lowValue === 0) return low * 100;
  if (highValue === 0) return high * 100;

  for (const candidate of [10, 100, 1_000, 10_000, 1_000_000]) {
    if (lowValue * highValue < 0) break;
    high = candidate;
    highValue = npv(high, sorted, origin);
  }

  if (lowValue * highValue > 0) return null;

  for (let step = 0; step < 200; step += 1) {
    const middle = (low + high) / 2;
    const value = npv(middle, sorted, origin);
    if (Math.abs(value) < 1e-7) return middle * 100;
    if (lowValue * value < 0) {
      high = middle;
    } else {
      low = middle;
      lowValue = value;
    }
  }

  return ((low + high) / 2) * 100;
}

function snapshotAtOrBefore(snapshots: readonly Snapshot[], at: number): Snapshot | null {
  let found: Snapshot | null = null;
  for (const point of snapshots) {
    if (point.at <= at) found = point;
    else break;
  }
  return found;
}

export function summarizeCapital(input: PerformanceInput): CapitalSummary {
  const now = input.now ?? Date.now();
  const until = Math.min(input.until ?? now, now);
  const entries = input.entries.filter((entry) => entry.at <= now);
  if (entries.length === 0) return zeroSummary();

  const sortedEntries = [...entries].sort((a, b) => a.at - b.at || a.createdAt - b.createdAt);
  const firstAt = sortedEntries[0]?.at ?? now;
  const closedTrades = input.trades.filter(
    (summary) => summary.closedAt !== null && summary.closedAt <= now,
  );

  const items: TimelineItem[] = [];

  for (const entry of sortedEntries) {
    items.push({ kind: "capital", entry, at: entry.at });
  }
  for (const summary of input.trades) {
    // Before the first funding entry there is no capital to attribute a trade
    // to. A trade opened earlier may still close after funding, so only the
    // close and the P&L are kept in that case.
    if (summary.openedAt >= firstAt && summary.openedAt <= now) {
      items.push({ kind: "trade_open", summary, at: summary.openedAt });
    }
    if (summary.closedAt !== null && summary.closedAt >= firstAt && summary.closedAt <= now) {
      items.push({ kind: "trade_close", summary, at: summary.closedAt });
    }
  }

  items.sort((a, b) => {
    if (a.at !== b.at) return a.at - b.at;
    // Money must land before a trade that shares its timestamp.
    if (a.kind === "capital" && b.kind !== "capital") return -1;
    if (a.kind !== "capital" && b.kind === "capital") return 1;
    if (a.kind === "trade_open" && b.kind === "trade_close") return -1;
    if (a.kind === "trade_close" && b.kind === "trade_open") return 1;
    return 0;
  });

  let capital = 0;
  let units = 0;
  let nav = BASE_NAV;
  let startingCapital = 0;

  let totalDeposits = 0;
  let totalWithdrawals = 0;
  let capitalCharges = 0;
  let carriedForwardPnl = 0;

  let grossPnl = 0;
  let tradeFees = 0;

  let peakNav = BASE_NAV;
  let maxDrawdownPct = 0;

  const snapshots: Snapshot[] = [];
  const tradeMetrics: Record<string, TradePerformance> = {};

  function snapshot(at: number): void {
    snapshots.push({ at, capital, nav });
    if (nav > EPSILON) {
      peakNav = Math.max(peakNav, nav);
    }
    if (peakNav > EPSILON) {
      maxDrawdownPct = Math.max(maxDrawdownPct, drawdownFrom(peakNav, nav));
    }
  }

  function fund(amount: number): void {
    const available = Math.max(0, capital);

    if (units <= EPSILON || nav <= EPSILON) {
      // First funding, or a fresh start after a total loss. Either way the
      // investor enters at NAV 100.
      capital = available + amount;
      nav = BASE_NAV;
      units = capital / BASE_NAV;
      return;
    }

    capital = available + amount;
    units += amount / nav;
    nav = safeNav(capital, units);
  }

  function redeem(amount: number): number {
    const available = Math.max(0, capital);
    const actual = Math.min(amount, available);
    const currentNav = nav > EPSILON ? nav : safeNav(available, units);

    capital = available - actual;
    if (units > EPSILON && currentNav > EPSILON) {
      units = Math.max(0, units - actual / currentNav);
    }
    nav = units > EPSILON ? safeNav(capital, units) : BASE_NAV;
    return actual;
  }

  function moveNav(nextCapital: number): void {
    capital = Math.max(0, nextCapital);
    nav = safeNav(capital, units);
  }

  for (const item of items) {
    if (item.kind === "capital") {
      const { entry } = item;

      switch (entry.eventType) {
        case "initial_balance":
          if (units <= EPSILON) {
            startingCapital = entry.amount;
            capital = entry.amount;
            nav = BASE_NAV;
            units = entry.amount / BASE_NAV;
          } else {
            // A second starting balance is a deposit, not a reset.
            fund(entry.amount);
          }
          break;
        case "deposit":
          totalDeposits += entry.amount;
          fund(entry.amount);
          break;
        case "withdrawal":
          totalWithdrawals += redeem(entry.amount);
          break;
        case "charges":
          capitalCharges += entry.amount;
          moveNav(capital - entry.amount);
          break;
        case "carried_forward_pnl":
          carriedForwardPnl += entry.amount;
          moveNav(capital + entry.amount);
          break;
      }

      snapshot(entry.at);
    } else if (item.kind === "trade_open") {
      const peak = peakPositionValue(item.summary);
      const capitalAtEntry = Math.max(0, capital);
      tradeMetrics[item.summary.trade.id] = {
        capitalAtEntry,
        peakPositionValue: peak,
        allocationPct: capitalAtEntry > EPSILON ? (peak / capitalAtEntry) * 100 : 0,
        rocPct: capitalAtEntry > EPSILON ? (item.summary.netPnl / capitalAtEntry) * 100 : 0,
      };
    } else {
      grossPnl += item.summary.grossPnl;
      tradeFees += item.summary.fees;
      moveNav(capital + item.summary.netPnl);
      snapshot(item.at);
    }
  }

  // The last snapshot may be an old trade close. Add today's point so the
  // current period always ends at the present.
  if (snapshots.length === 0) {
    snapshots.push({ at: firstAt, capital, nav });
  } else if ((snapshots[snapshots.length - 1]?.at ?? 0) < now) {
    snapshots.push({ at: now, capital, nav });
  }

  const currentCapital = snapshots[snapshots.length - 1]?.capital ?? capital;
  const currentNav = snapshots[snapshots.length - 1]?.nav ?? nav;
  const totalCharges = tradeFees + capitalCharges;
  const grossPnlWithCarry = grossPnl + carriedForwardPnl;
  const netPnl = grossPnlWithCarry - totalCharges;

  let currentDrawdownPct = 0;
  if (currentNav > EPSILON) {
    peakNav = Math.max(peakNav, currentNav);
    currentDrawdownPct = drawdownFrom(peakNav, currentNav);
  } else if (peakNav > EPSILON) {
    currentDrawdownPct = 100;
  }

  const since = input.since ?? null;
  const base: Snapshot = { at: 0, capital: 0, nav: BASE_NAV };
  let start = base;
  let flowStartCapital = 0;
  if (since !== null) {
    for (const point of snapshots) {
      if (point.at <= since) start = point;
      else break;
    }
    flowStartCapital = start.capital;
    // A period that starts before the first funding still has capital at its
    // beginning: the first deposit. Use NAV 100, matching the unit base.
    if (until >= firstAt && start.capital <= EPSILON && startingCapital > EPSILON) {
      start = { at: since, capital: startingCapital, nav: BASE_NAV };
    }
  } else {
    // All time starts at the first funding snapshot, not at NAV 100 with zero
    // capital, so the starting-capital card is meaningful.
    start = snapshots[0] ?? base;
  }

  const allTimeEnd = snapshots[snapshots.length - 1] ?? base;
  const end = snapshotAtOrBefore(snapshots, until) ?? {
    at: until,
    capital: 0,
    nav: BASE_NAV,
  };
  const startNav = start.nav > EPSILON ? start.nav : BASE_NAV;
  const endNav = end.nav > EPSILON ? end.nav : startNav;
  const periodReturnPct = startNav > EPSILON ? (endNav / startNav - 1) * 100 : 0;

  let periodNetInflows = 0;
  let periodGrossPnl = 0;
  let periodCarriedForwardPnl = 0;
  let periodCharges = 0;
  let periodClosedTrades = 0;
  let periodWins = 0;
  let periodLosses = 0;
  let periodPeak = startNav;
  let periodDrawdown = 0;

  for (const entry of sortedEntries) {
    if (since !== null && entry.at < since) continue;
    if (entry.at > until) continue;
    if (entry.eventType === "deposit") periodNetInflows += entry.amount;
    else if (entry.eventType === "withdrawal") periodNetInflows -= entry.amount;
    else if (entry.eventType === "charges") periodCharges += entry.amount;
    else if (entry.eventType === "carried_forward_pnl") {
      periodCarriedForwardPnl += entry.amount;
      periodGrossPnl += entry.amount;
    }
  }

  for (const summary of closedTrades) {
    if (since !== null && (summary.closedAt ?? 0) < since) continue;
    if ((summary.closedAt ?? 0) > until) continue;
    periodClosedTrades += 1;
    periodGrossPnl += summary.grossPnl;
    periodCharges += summary.fees;
    if (summary.netPnl > EPSILON) periodWins += 1;
    else if (summary.netPnl < -EPSILON) periodLosses += 1;
  }

  for (const point of snapshots) {
    if (point.at < start.at) continue;
    if (point.at > end.at) break;
    periodPeak = Math.max(periodPeak, point.nav);
    periodDrawdown = Math.max(periodDrawdown, drawdownFrom(periodPeak, point.nav));
  }

  const allTimeFlows: CashFlow[] = [];
  const periodFlows: CashFlow[] = [];

  if (since !== null && flowStartCapital > EPSILON) {
    periodFlows.push({ at: since, amount: -flowStartCapital });
  }

  for (const entry of sortedEntries) {
    if (entry.eventType === "initial_balance" || entry.eventType === "deposit") {
      allTimeFlows.push({ at: entry.at, amount: -entry.amount });
    } else if (entry.eventType === "withdrawal") {
      allTimeFlows.push({ at: entry.at, amount: entry.amount });
    }

    if (since !== null && entry.at < since) continue;
    if (entry.at > until) continue;
    if (entry.eventType === "initial_balance" || entry.eventType === "deposit") {
      periodFlows.push({ at: entry.at, amount: -entry.amount });
    } else if (entry.eventType === "withdrawal") {
      periodFlows.push({ at: entry.at, amount: entry.amount });
    }
  }

  if (allTimeEnd.capital > EPSILON) {
    allTimeFlows.push({ at: now, amount: allTimeEnd.capital });
  }
  if (end.capital > EPSILON) {
    periodFlows.push({ at: until, amount: end.capital });
  }

  const allTimeXirr = xirr(allTimeFlows);
  const periodXirr = xirr(periodFlows);
  const periodGrossReturnPct = start.capital > EPSILON ? (periodGrossPnl / start.capital) * 100 : 0;

  return {
    hasCapital: true,
    allTime: {
      startingCapital: round(startingCapital, 2),
      currentCapital: round(currentCapital, 2),
      nav: round(currentNav, 4),
      returnPct: round((currentNav / BASE_NAV - 1) * 100, 4),
      totalDeposits: round(totalDeposits, 2),
      totalWithdrawals: round(totalWithdrawals, 2),
      netInflows: round(totalDeposits - totalWithdrawals, 2),
      grossPnl: round(grossPnlWithCarry, 2),
      tradeFees: round(tradeFees, 2),
      capitalCharges: round(capitalCharges, 2),
      totalCharges: round(totalCharges, 2),
      carriedForwardPnl: round(carriedForwardPnl, 2),
      netPnl: round(netPnl, 2),
      peakNav: round(peakNav, 4),
      maxDrawdownPct: round(maxDrawdownPct, 4),
      currentDrawdownPct: round(currentDrawdownPct, 4),
      xirrPct: allTimeXirr === null ? null : round(allTimeXirr, 4),
    },
    period: {
      startingCapital: round(start.capital, 2),
      endingCapital: round(end.capital, 2),
      startingNav: round(startNav, 4),
      endingNav: round(endNav, 4),
      returnPct: round(periodReturnPct, 4),
      grossReturnPct: round(periodGrossReturnPct, 4),
      netInflows: round(periodNetInflows, 2),
      grossPnl: round(periodGrossPnl, 2),
      carriedForwardPnl: round(periodCarriedForwardPnl, 2),
      charges: round(periodCharges, 2),
      netPnl: round(periodGrossPnl - periodCharges, 2),
      drawdownPct: round(periodDrawdown, 4),
      closedTrades: periodClosedTrades,
      winningTrades: periodWins,
      losingTrades: periodLosses,
      winRate: periodClosedTrades > 0 ? round((periodWins / periodClosedTrades) * 100, 2) : 0,
      xirrPct: periodXirr === null ? null : round(periodXirr, 4),
    },
    tradeMetrics,
  };
}
