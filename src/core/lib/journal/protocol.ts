export const JOURNAL_DEFAULT_NAME = "Default";

/** Page-owned settings. Not part of the ledger. */
export const JOURNAL_SETTINGS_KEY = "atlas.journal.v1.settings";

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
