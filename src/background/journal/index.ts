import { registerBackgroundHandler } from "../utils/router";
import { JOURNAL_BACKGROUND_ACTION } from "@atlas/core/lib/journal/protocol";
import { JournalStore } from "@atlas/core/lib/journal/store";
import type { BrokerId, CommitImportInput, ExecutionQuery } from "@atlas/core/lib/journal/types";
import type { TradeInput, TradeListQuery } from "@atlas/core/lib/journal/trade";
import { IndexedDbPersistence } from "./idb";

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
  const store = new JournalStore(new IndexedDbPersistence());

  registerBackgroundHandler(JOURNAL_BACKGROUND_ACTION, (payload) => {
    const request = body(payload);

    switch (request.op) {
      case "state":
        return store.state();

      case "createJournal":
        return store.createJournal(request.name as string);

      case "setActiveJournal":
        return store.setActiveJournal(request.journalId as string);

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

      case "listTrades":
        return store.listTrades(request.query as TradeListQuery);

      case "getTrade":
        return store.getTrade(request.tradeId as string);

      case "createTrade":
        return store.createTrade(request.input as TradeInput);

      case "updateTrade":
        return store.updateTrade(request.tradeId as string, request.input as TradeInput);

      case "deleteTrade":
        return store.deleteTrade(request.tradeId as string);

      default:
        throw new Error(`Unknown journal operation: ${String(request.op)}`);
    }
  });
}
