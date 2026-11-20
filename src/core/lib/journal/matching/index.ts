import type { Execution, MatchingEngine, MatchingPolicy, Trade } from "../types";
import { fifoEngine, lifoEngine } from "./fifo";
import { wavgEngine } from "./wavg";

export { fifoEngine, lifoEngine, wavgEngine };

const engines: Record<MatchingPolicy, MatchingEngine> = {
  fifo: fifoEngine,
  lifo: lifoEngine,
  wavg: wavgEngine,
};

export function getEngine(policy: MatchingPolicy): MatchingEngine {
  return engines[policy];
}

export function listEngines(): MatchingEngine[] {
  return Object.values(engines);
}

/**
 * Buckets are account-scoped on purpose. Two accounts in one journal never pair
 * an entry with another account's exit; the unified list is a display concern.
 */
function bucketKey(execution: Execution): string {
  return [
    execution.accountId,
    execution.symbol.exchange,
    execution.symbol.tradingSymbol,
    execution.product,
  ].join("\u0000");
}

export function deriveTrades(executions: readonly Execution[], policy: MatchingPolicy): Trade[] {
  const engine = getEngine(policy);
  const buckets = new Map<string, Execution[]>();

  for (const execution of executions) {
    const key = bucketKey(execution);
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.push(execution);
    } else {
      buckets.set(key, [execution]);
    }
  }

  const trades: Trade[] = [];
  for (const bucket of buckets.values()) {
    trades.push(...engine.match(bucket));
  }

  return trades.sort((a, b) => b.openedAt - a.openedAt);
}
