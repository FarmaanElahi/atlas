import { JOURNAL_COLUMNS, sortFieldForColumn, type JournalColumnId } from "./columns";
import type { TradeQuery } from "@atlas/core/lib/journal/types";

export const JOURNAL_SETTINGS_VERSION = 1;

export type JournalTab = "trades" | "executions";

export interface JournalSettings {
  version: number;
  /** `null` means the default order: newest first. */
  sortColumn: JournalColumnId | null;
  sortDescending: boolean;
  /** `null` means every account in the journal. */
  accountIds: string[] | null;
  tab: JournalTab;
}

export const DEFAULT_SETTINGS: JournalSettings = {
  version: JOURNAL_SETTINGS_VERSION,
  sortColumn: null,
  sortDescending: true,
  accountIds: null,
  tab: "trades",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isColumnId(value: unknown): value is JournalColumnId {
  return typeof value === "string" && JOURNAL_COLUMNS.some((column) => column.id === value);
}

/**
 * Settings come out of `chrome.storage.local`, whose shape is unknown by
 * definition. Anything unrecognised falls back to the default for that field,
 * so an older or corrupted record never breaks the page.
 */
export function parseSettings(raw: unknown): JournalSettings {
  if (!isRecord(raw)) return { ...DEFAULT_SETTINGS };

  const accountIds =
    Array.isArray(raw.accountIds) && raw.accountIds.every((id) => typeof id === "string")
      ? raw.accountIds
      : null;

  return {
    version: JOURNAL_SETTINGS_VERSION,
    sortColumn: isColumnId(raw.sortColumn) ? raw.sortColumn : null,
    sortDescending:
      typeof raw.sortDescending === "boolean"
        ? raw.sortDescending
        : DEFAULT_SETTINGS.sortDescending,
    accountIds,
    tab: raw.tab === "executions" ? "executions" : "trades",
  };
}

export function toTradeQuery(settings: JournalSettings): TradeQuery {
  const query: TradeQuery = {
    sort: settings.sortColumn
      ? { field: sortFieldForColumn(settings.sortColumn), descending: settings.sortDescending }
      : { field: "openedAt", descending: true },
  };

  if (settings.accountIds !== null) query.accountIds = settings.accountIds;
  return query;
}
