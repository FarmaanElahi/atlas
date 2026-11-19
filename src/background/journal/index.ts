import { registerBackgroundHandler } from "../utils/router";
import { JOURNAL_BACKGROUND_ACTION } from "@atlas/core/lib/journal/protocol";
import { JournalStore } from "@atlas/core/lib/journal/store";
import type {
  BrokerId,
  CommitImportInput,
  ExecutionQuery,
  MatchingPolicy,
  TradeQuery,
} from "@atlas/core/lib/journal/types";
import { IndexedDbPersistence } from "./idb";

function body(payload: unknown): Record<string, unknown> {
  return typeof payload === "object" && payload !== null
    ? (payload as Record<string, unknown>)
    : {};
}

/**
 * Worker side of the journal. It owns the ledger and derivation; the page only
 * asks for results.
 */
export function installJournal(): void {
  const store = new JournalStore(new IndexedDbPersistence());

  registerBackgroundHandler(JOURNAL_BACKGROUND_ACTION, (payload) => {
    const request = body(payload);

    switch (request.op) {
      case "state":
        return store.state();

      case "addAccount":
        return store.addAccount({
          broker: request.broker as BrokerId,
          accountId: request.accountId as string,
        });

      case "clearAccount":
        return store.clearAccount(request.accountId as string);

      case "countExisting":
        return store.countExisting(request.accountId as string, request.brokerTradeIds as string[]);

      case "commitImport":
        return store.commitImport(request as unknown as CommitImportInput);

      case "listImports":
        return store.listImports(request.accountId as string | undefined);

      case "listTrades":
        return store.listTrades(request.query as TradeQuery);

      case "listExecutions":
        return store.listExecutions(request.query as ExecutionQuery);

      case "setPolicy":
        return store.setPolicy(request.policy as MatchingPolicy);

      case "setAnnotation":
        return store.setAnnotation(request.tradeKey as string, request.notes as string);

      case "listAnnotations":
        return store.listAnnotations();

      default:
        throw new Error(`Unknown journal operation: ${String(request.op)}`);
    }
  });
}
