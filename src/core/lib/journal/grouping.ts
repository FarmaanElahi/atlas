import { deriveTrades } from "./matching";
import type { Trade, TradeFill } from "./trade";
import type { Execution, MatchingPolicy } from "./types";

/**
 * Groups a bucket of executions into trades using the matching engines.
 *
 * The engine already aggregates fills by order id, so one leg becomes one fill,
 * and an order is classified as entry or exit by the running position rather
 * than by a stored flag. A trade is flat-to-flat; a sign flip starts the next.
 *
 * The id comes from the engine's stable trade key, so re-importing the same
 * executions produces the same ids and cannot duplicate trades.
 */
export function groupingPolicyOf(value: unknown): MatchingPolicy {
  return value === "lifo" || value === "wavg" ? value : "fifo";
}

export function importedTrades(
  executions: Execution[],
  journalId: string,
  policy: MatchingPolicy,
): Trade[] {
  return deriveTrades(executions, policy).map((matched) => {
    const fills: TradeFill[] = matched.legs.map((leg) => ({
      id: leg.orderId,
      side: leg.side,
      quantity: leg.quantity,
      price: leg.avgPrice,
      at: leg.executedAt,
      fee: leg.fee,
      executionIds: [...leg.executionIds],
    }));

    return {
      id: matched.tradeKey,
      journalId,
      accountId: matched.accountId,
      source: "imported",
      symbol: matched.symbol,
      direction: matched.direction,
      fills,
      notes: "",
      tags: [],
      stopLoss: null,
      target: null,
      createdAt: matched.openedAt,
      updatedAt: matched.openedAt,
    };
  });
}

/** Execution ids already represented by an imported trade. */
export function groupedExecutionIds(trades: readonly Trade[]): Set<string> {
  const ids = new Set<string>();
  for (const trade of trades) {
    if (trade.source !== "imported") continue;
    for (const fill of trade.fills) {
      for (const executionId of fill.executionIds) ids.add(executionId);
    }
  }
  return ids;
}
