import { matchLots, type MatchedOrder } from "./lot-matching";
import type { Trade } from "./trade";
import type { Execution, Journal } from "./types";

export interface ProjectionInput {
  journal: Journal;
  executions: readonly Execution[];
  manualTrades: readonly Trade[];
}

function orderKey(execution: Execution): string {
  return `${execution.accountId}|${execution.orderId || execution.brokerTradeId}`;
}

/** One order: its fills aggregated, so a split order is one entry or one exit. */
function aggregateOrders(executions: readonly Execution[]): MatchedOrder[] {
  const orders = new Map<string, MatchedOrder>();

  for (const execution of executions) {
    const key = orderKey(execution);
    const existing = orders.get(key);

    if (existing) {
      const quantity = existing.quantity + execution.quantity;
      existing.price =
        quantity > 0
          ? (existing.price * existing.quantity + execution.price * execution.quantity) / quantity
          : execution.price;
      existing.quantity = quantity;
      existing.fee += execution.fee;
      existing.at = Math.min(existing.at, execution.executedAt);
      existing.executionIds.push(execution.id);
      continue;
    }

    orders.set(key, {
      orderId: key,
      side: execution.side,
      quantity: execution.quantity,
      price: execution.price,
      at: execution.executedAt,
      fee: execution.fee,
      executionIds: [execution.id],
    });
  }

  return [...orders.values()].sort((a, b) => a.at - b.at);
}

function bucketKey(execution: Execution): string {
  return [
    execution.accountId,
    execution.symbol.exchange,
    execution.symbol.tradingSymbol,
    execution.product,
  ].join("\u0000");
}

function toTrade(
  journal: Journal,
  accountId: string,
  symbol: Execution["symbol"],
  run: ReturnType<typeof matchLots>[number],
): Trade {
  const first = run.fills[0];
  const openedAt = first?.at ?? 0;

  return {
    id: `${accountId}|${symbol.exchange}:${symbol.tradingSymbol}|${run.direction}|${openedAt}`,
    journalId: journal.id,
    accountId,
    source: "imported",
    symbol,
    direction: run.direction,
    realizedCost: run.realizedCost,
    fills: run.fills,
    notes: "",
    tags: [],
    stopLoss: null,
    target: null,
    createdAt: openedAt,
    updatedAt: run.fills[run.fills.length - 1]?.at ?? openedAt,
  };
}

/**
 * Builds the trade list: imported trades derived from executions at the
 * journal's policy, plus the trades the trader wrote.
 */
export function projectTrades(input: ProjectionInput): Trade[] {
  const buckets = new Map<string, Execution[]>();
  for (const execution of input.executions) {
    const key = bucketKey(execution);
    const list = buckets.get(key);
    if (list) list.push(execution);
    else buckets.set(key, [execution]);
  }

  const derived: Trade[] = [];
  for (const bucket of buckets.values()) {
    const [first] = bucket;
    if (!first) continue;

    const runs = matchLots(aggregateOrders(bucket), input.journal.policy);
    for (const run of runs) {
      derived.push(toTrade(input.journal, first.accountId, first.symbol, run));
    }
  }

  return [...derived, ...input.manualTrades.filter((trade) => trade.source === "manual")];
}
