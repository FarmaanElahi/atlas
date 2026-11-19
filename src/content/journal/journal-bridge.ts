import { installPageBridgeHandler } from "../bridge/page-bridge";
import { requestBackground } from "../background/runtime-client";
import {
  JOURNAL_BACKGROUND_ACTION,
  JOURNAL_REQUEST,
  JOURNAL_RESPONSE,
  JOURNAL_RPC_TIMEOUT_MS,
} from "@atlas/core/lib/journal/protocol";

/**
 * Content-script side of the Journal API. It owns no trade state; it forwards
 * page requests to the service worker, which owns the ledger.
 */
export function installJournalBridge(): () => void {
  return installPageBridgeHandler({
    requestType: JOURNAL_REQUEST,
    responseType: JOURNAL_RESPONSE,
    handle(request) {
      return requestBackground(JOURNAL_BACKGROUND_ACTION, request, JOURNAL_RPC_TIMEOUT_MS);
    },
  });
}
