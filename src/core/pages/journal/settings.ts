import { JOURNAL_COLUMNS, sortFieldForColumn, type JournalColumnId } from "./columns";
import type { TradeListQuery } from "@atlas/core/lib/journal/trade";

export const JOURNAL_SETTINGS_VERSION = 2;

export type JournalTab = "trades" | "executions";
export type JournalPeriod = "1w" | "1m" | "3m" | "6m" | "1y" | "ytd" | "all";

export interface JournalSettings {
  version: number;
  /** `null` means the default order: newest first. */
  sortColumn: JournalColumnId | null;
  sortDescending: boolean;
  /** Case-insensitive symbol filter; empty means no filter. */
  symbolFilter: string;
  tab: JournalTab;
  period: JournalPeriod;
  /** Row checkboxes for merge and split. Off by default. */
  selectMode: boolean;
}

export const DEFAULT_SETTINGS: JournalSettings = {
  version: JOURNAL_SETTINGS_VERSION,
  sortColumn: null,
  sortDescending: true,
  symbolFilter: "",
  tab: "trades",
  period: "all",
  selectMode: false,
};

const PERIODS: readonly JournalPeriod[] = ["1w", "1m", "3m", "6m", "1y", "ytd", "all"];

function isPeriod(value: unknown): value is JournalPeriod {
  return typeof value === "string" && (PERIODS as readonly string[]).includes(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isColumnId(value: unknown): value is JournalColumnId {
  return typeof value === "string" && JOURNAL_COLUMNS.some((column) => column.id === value);
}

/**
 * Settings come out of `chrome.storage.local`, whose shape is unknown by
 * definition. Anything unrecognised falls back to the default for that field,
 * so an older record never breaks the page.
 */
export function parseSettings(raw: unknown): JournalSettings {
  if (!isRecord(raw)) return { ...DEFAULT_SETTINGS };

  return {
    version: JOURNAL_SETTINGS_VERSION,
    sortColumn: isColumnId(raw.sortColumn) ? raw.sortColumn : null,
    sortDescending:
      typeof raw.sortDescending === "boolean"
        ? raw.sortDescending
        : DEFAULT_SETTINGS.sortDescending,
    symbolFilter: typeof raw.symbolFilter === "string" ? raw.symbolFilter : "",
    tab: raw.tab === "executions" ? "executions" : "trades",
    period: isPeriod(raw.period) ? raw.period : "all",
    selectMode: raw.selectMode === true,
  };
}

export function toTradeQuery(settings: JournalSettings): TradeListQuery {
  const query: TradeListQuery = {
    sort: settings.sortColumn
      ? { field: sortFieldForColumn(settings.sortColumn), descending: settings.sortDescending }
      : { field: "openedAt", descending: true },
  };

  const symbol = settings.symbolFilter.trim();
  if (symbol !== "") query.symbol = symbol;
  return query;
}
