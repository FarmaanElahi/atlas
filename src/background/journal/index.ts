import { registerBackgroundHandler } from "../utils/router";
import { JOURNAL_BACKGROUND_ACTION } from "@atlas/core/lib/journal/protocol";
import { ExecutionStore } from "@atlas/core/lib/journal/store";
import type { BrokerId, CommitImportInput, ExecutionQuery } from "@atlas/core/lib/journal/types";
import { IndexedDbExecutionPersistence } from "./idb";

function body(payload: unknown): Record<string, unknown> {
  return typeof payload === "object" && payload !== null
    ? (payload as Record<string, unknown>)
    : {};
}

/**
 * Worker side of the journal. It owns stored trades, the execution ledger, and
 * derivation; the page only asks for results.
 */
export function installJournal(): void {
  const store = new ExecutionStore(new IndexedDbExecutionPersistence());

  registerBackgroundHandler(JOURNAL_BACKGROUND_ACTION, (payload) => {
    const request = body(payload);

    switch (request.op) {
      case "listAccounts":
        return store.listAccounts();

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

      case "listExecutions":
        return store.listExecutions(request.query as ExecutionQuery);

      default:
        throw new Error(`Unknown journal operation: ${String(request.op)}`);
    }
  });
}
