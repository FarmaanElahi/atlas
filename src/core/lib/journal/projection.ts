import { matchLots, type MatchedOrder } from "./lot-matching";
import type { Trade } from "./trade";
import type { Execution, Journal } from "./types";

export interface TradeOverrideRecord {
  id: string;
  journalId: string;
  executionIds: string[];
  groups: string[][];
}

export interface ProjectionInput {
  journal: Journal;
  executions: readonly Execution[];
  manualTrades: readonly Trade[];
  overrides: readonly TradeOverrideRecord[];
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
function tradeExecutionIds(trade: Trade): string[] {
  return trade.fills.flatMap((fill) => fill.executionIds);
}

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

  const overrides = input.overrides.filter((item) => item.journalId === input.journal.id);
  const claimed = new Set(overrides.flatMap((item) => item.executionIds));
  const kept = derived.filter((trade) => {
    const ids = tradeExecutionIds(trade);
    return !(ids.length > 0 && ids.every((id) => claimed.has(id)));
  });

  const byId = new Map(input.executions.map((execution) => [execution.id, execution]));
  const corrected: Trade[] = [];
  for (const override of overrides) {
    for (const group of override.groups) {
      const executions = group
        .map((id) => byId.get(id))
        .filter((execution): execution is Execution => execution !== undefined);
      const [first] = executions;
      if (!first) continue;

      const runs = matchLots(aggregateOrders(executions), input.journal.policy);
      if (runs.length === 0) continue;

      // A correction names one trade. If its fills contain several flat runs,
      // they are combined, because the trader said they belong together.
      const combined =
        runs.length === 1
          ? runs[0]!
          : {
              direction: runs[0]!.direction,
              fills: runs.flatMap((run) => run.fills),
              realizedCost: runs.reduce((sum, run) => sum + run.realizedCost, 0),
              openCost: runs.reduce((sum, run) => sum + run.openCost, 0),
              openQuantity: runs.reduce((sum, run) => sum + run.openQuantity, 0),
            };

      corrected.push(toTrade(input.journal, first.accountId, first.symbol, combined));
    }
  }

  return [
    ...kept,
    ...corrected,
    ...input.manualTrades.filter((trade) => trade.source === "manual"),
  ];
}
