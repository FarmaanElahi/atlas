import type {
  Execution,
  OrderSide,
  PlatformSymbol,
  Trade,
  TradeDirection,
  TradeLeg,
  TradeStatus,
} from "../types";

export type LotStrategy = "fifo" | "lifo" | "wavg";

const EPSILON = 1e-9;

interface Lot {
  quantity: number;
  price: number;
}

interface LegBuilder {
  orderId: string;
  side: OrderSide;
  quantity: number;
  value: number;
  fee: number;
  executedAt: number;
  fillCount: number;
  executionIds: string[];
}

interface OpenTrade {
  accountId: string;
  symbol: PlatformSymbol;
  direction: TradeDirection;
  openedAt: number;
  lastAt: number;
  entryQuantity: number;
  entryValue: number;
  exitQuantity: number;
  exitValue: number;
  closedCost: number;
  closedGross: number;
  fees: number;
  lots: Lot[];
  legs: Map<string, LegBuilder>;
  executionIds: Set<string>;
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function totalLots(lots: readonly Lot[]): number {
  return lots.reduce((total, lot) => total + lot.quantity, 0);
}

function sideOf(direction: TradeDirection): OrderSide {
  return direction === "long" ? "buy" : "sell";
}

/**
 * Consumes `quantity` from the open lots and returns the cost basis consumed.
 * FIFO and LIFO pop whole lots; weighted average scales every lot, which is the
 * same realised figure as averaging the cost.
 */
function takeLots(lots: Lot[], quantity: number, strategy: LotStrategy): number {
  if (strategy === "wavg") {
    const openQuantity = totalLots(lots);
    const openValue = lots.reduce((total, lot) => total + lot.quantity * lot.price, 0);
    const average = openQuantity > 0 ? openValue / openQuantity : 0;
    const ratio = openQuantity > 0 ? Math.max(0, 1 - quantity / openQuantity) : 0;
    for (const lot of lots) lot.quantity *= ratio;
    return quantity * average;
  }

  let remaining = quantity;
  let cost = 0;

  while (remaining > EPSILON && lots.length > 0) {
    const index = strategy === "lifo" ? lots.length - 1 : 0;
    const lot = lots[index];
    if (!lot) break;

    const used = Math.min(lot.quantity, remaining);

    cost += used * lot.price;
    lot.quantity -= used;
    remaining -= used;

    if (lot.quantity <= EPSILON) lots.splice(index, 1);
  }

  return cost;
}

function addLeg(
  trade: OpenTrade,
  execution: Execution,
  side: OrderSide,
  quantity: number,
  price: number,
  fee: number,
): void {
  const orderId = execution.orderId || execution.brokerTradeId;
  const key = `${side}\u0000${orderId}`;
  const existing = trade.legs.get(key);

  if (existing) {
    existing.quantity += quantity;
    existing.value += quantity * price;
    existing.fee += fee;
    existing.fillCount += 1;
    existing.executedAt = Math.min(existing.executedAt, execution.executedAt);
    existing.executionIds.push(execution.id);
    return;
  }

  trade.legs.set(key, {
    orderId,
    side,
    quantity,
    value: quantity * price,
    fee,
    executedAt: execution.executedAt,
    fillCount: 1,
    executionIds: [execution.id],
  });
}

function feeShare(execution: Execution, quantity: number): number {
  if (execution.fee === 0) return 0;
  const ratio = execution.quantity > 0 ? quantity / execution.quantity : 0;
  return execution.fee * ratio;
}

function startTrade(execution: Execution, direction: TradeDirection): OpenTrade {
  return {
    accountId: execution.accountId,
    symbol: execution.symbol,
    direction,
    openedAt: execution.executedAt,
    lastAt: execution.executedAt,
    entryQuantity: 0,
    entryValue: 0,
    exitQuantity: 0,
    exitValue: 0,
    closedCost: 0,
    closedGross: 0,
    fees: 0,
    lots: [],
    legs: new Map(),
    executionIds: new Set(),
  };
}

function finalizeLegs(trade: OpenTrade): TradeLeg[] {
  return [...trade.legs.values()]
    .map((leg) => ({
      orderId: leg.orderId,
      side: leg.side,
      quantity: round(leg.quantity, 6),
      avgPrice: round(leg.quantity > 0 ? leg.value / leg.quantity : 0, 4),
      value: round(leg.value, 2),
      fee: round(leg.fee, 2),
      executedAt: leg.executedAt,
      fillCount: leg.fillCount,
      executionIds: leg.executionIds,
    }))
    .sort((a, b) => a.executedAt - b.executedAt);
}

function finalize(trade: OpenTrade): Trade {
  const openQuantity = totalLots(trade.lots);
  const avgEntryPrice = trade.entryQuantity > 0 ? trade.entryValue / trade.entryQuantity : 0;
  const avgExitPrice = trade.exitQuantity > 0 ? trade.exitValue / trade.exitQuantity : null;
  const grossPnl = trade.closedGross;
  const netPnl = grossPnl - trade.fees;
  const isOpen = openQuantity > EPSILON;

  let status: TradeStatus = "open";
  if (!isOpen) {
    if (netPnl > 0) status = "win";
    else if (netPnl < 0) status = "loss";
    else status = "breakeven";
  }

  const returnPct = trade.closedCost > 0 ? (netPnl / trade.closedCost) * 100 : 0;
  const closedAt = isOpen ? null : trade.lastAt;

  return {
    tradeKey: [
      trade.accountId,
      `${trade.symbol.exchange}:${trade.symbol.tradingSymbol}`,
      trade.direction,
      trade.openedAt,
    ].join("|"),
    accountId: trade.accountId,
    symbol: trade.symbol,
    direction: trade.direction,
    status,
    quantity: round(trade.entryQuantity, 6),
    openQuantity: round(openQuantity, 6),
    avgEntryPrice: round(avgEntryPrice, 4),
    avgExitPrice: avgExitPrice === null ? null : round(avgExitPrice, 4),
    grossPnl: round(grossPnl, 2),
    fees: round(trade.fees, 2),
    netPnl: round(netPnl, 2),
    returnPct: round(returnPct, 4),
    openedAt: trade.openedAt,
    closedAt,
    durationMs: closedAt === null ? null : closedAt - trade.openedAt,
    executionCount: trade.executionIds.size,
    legs: finalizeLegs(trade),
  };
}

/**
 * Matches one bucket, oldest execution first. A sign flip closes the current
 * trade and opens the next one at the same execution.
 */
export function matchBucket(executions: readonly Execution[], strategy: LotStrategy): Trade[] {
  const ordered = [...executions].sort((a, b) => a.executedAt - b.executedAt);
  const trades: Trade[] = [];
  let current: OpenTrade | null = null;

  const flush = () => {
    if (!current) return;
    trades.push(finalize(current));
    current = null;
  };

  for (const execution of ordered) {
    let remaining = execution.quantity;

    while (remaining > EPSILON) {
      if (!current) {
        current = startTrade(execution, execution.side === "buy" ? "long" : "short");
        const fee = feeShare(execution, remaining);
        current.lots.push({ quantity: remaining, price: execution.price });
        current.entryQuantity += remaining;
        current.entryValue += remaining * execution.price;
        current.lastAt = execution.executedAt;
        current.executionIds.add(execution.id);
        addLeg(current, execution, execution.side, remaining, execution.price, fee);
        current.fees += fee;
        break;
      }

      const openingSide = sideOf(current.direction);

      if (execution.side === openingSide) {
        const fee = feeShare(execution, remaining);
        current.lots.push({ quantity: remaining, price: execution.price });
        current.entryQuantity += remaining;
        current.entryValue += remaining * execution.price;
        current.lastAt = execution.executedAt;
        current.executionIds.add(execution.id);
        addLeg(current, execution, execution.side, remaining, execution.price, fee);
        current.fees += fee;
        break;
      }

      const openQuantity = totalLots(current.lots);
      if (openQuantity <= EPSILON) {
        flush();
        continue;
      }

      const closed = Math.min(remaining, openQuantity);
      const cost = takeLots(current.lots, closed, strategy);
      const fee = feeShare(execution, closed);

      current.closedCost += cost;
      current.closedGross += execution.price * closed - cost;
      current.exitQuantity += closed;
      current.exitValue += execution.price * closed;
      current.fees += fee;
      current.lastAt = execution.executedAt;
      current.executionIds.add(execution.id);
      addLeg(current, execution, execution.side, closed, execution.price, fee);

      remaining -= closed;

      if (totalLots(current.lots) <= EPSILON) flush();
    }
  }

  flush();

  return trades.sort((a, b) => b.openedAt - a.openedAt);
}
