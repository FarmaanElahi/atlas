export const JOURNAL_REQUEST = "atlas:journal:request";
export const JOURNAL_RESPONSE = "atlas:journal:response";
export const JOURNAL_BACKGROUND_ACTION = "journal/request";
export const JOURNAL_RPC_TIMEOUT_MS = 60_000;

export const JOURNAL_DB_NAME = "atlas-journal";
export const JOURNAL_DB_VERSION = 2;

export const JOURNAL_DEFAULT_NAME = "Default";

/** Page-owned settings. Not part of the ledger. */
export const JOURNAL_SETTINGS_KEY = "atlas.journal.v1.settings";

export const JOURNAL_OPS = [
  "state",
  "createJournal",
  "setActiveJournal",
  "addAccount",
  "clearAccount",
  "countExisting",
  "commitImport",
  "listImports",
  "listTrades",
  "getTrade",
  "createTrade",
  "updateTrade",
  "deleteTrade",
  "listExecutions",
] as const;

export type JournalOperation = (typeof JOURNAL_OPS)[number];

export interface JournalRequestPayload extends Record<string, unknown> {
  op: JournalOperation;
  [key: string]: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function isJournalOperation(value: unknown): value is JournalOperation {
  return typeof value === "string" && (JOURNAL_OPS as readonly string[]).includes(value);
}

export function isJournalRequest(value: unknown): value is JournalRequestPayload {
  return isRecord(value) && value.type === JOURNAL_REQUEST && isJournalOperation(value.op);
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
