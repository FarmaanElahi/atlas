import { JOURNAL_COLUMNS, sortFieldForColumn, type JournalColumnId } from "./columns";
import type { TradeListQuery } from "@atlas/core/lib/journal/trade";
import { fromIstInputValue, toIstInputValue } from "./format";

export const JOURNAL_SETTINGS_VERSION = 4;

export type JournalTab = "trades" | "executions";
export type JournalPeriod = "1w" | "1m" | "3m" | "6m" | "1y" | "ytd" | "all" | "custom";

export interface JournalSettings {
  version: number;
  /** `null` means the default order: newest first. */
  sortColumn: JournalColumnId | null;
  sortDescending: boolean;
  /** Case-insensitive symbol filter; empty means no filter. */
  symbolFilter: string;
  tab: JournalTab;
  period: JournalPeriod;
  /** Inclusive IST date range for the custom period, `YYYY-MM-DD`. */
  customFrom: string;
  customTo: string;
  /** Mask monetary values while keeping returns and entries visible. */
  privacy: boolean;
  /** Row checkboxes for merge and split. Off by default. */
  selectMode: boolean;
  /**
   * Visible table columns. `null` follows the panel width; an explicit list is
   * the trader's choice and applies to every journal.
   */
  visibleColumns: JournalColumnId[] | null;
}

export const DEFAULT_SETTINGS: JournalSettings = {
  version: JOURNAL_SETTINGS_VERSION,
  sortColumn: null,
  sortDescending: true,
  symbolFilter: "",
  tab: "trades",
  period: "all",
  customFrom: "",
  customTo: "",
  privacy: false,
  selectMode: false,
  visibleColumns: null,
};

const PERIODS: readonly JournalPeriod[] = ["1w", "1m", "3m", "6m", "1y", "ytd", "all", "custom"];

function isPeriod(value: unknown): value is JournalPeriod {
  return typeof value === "string" && (PERIODS as readonly string[]).includes(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isColumnId(value: unknown): value is JournalColumnId {
  return typeof value === "string" && JOURNAL_COLUMNS.some((column) => column.id === value);
}

function parseColumns(value: unknown): JournalColumnId[] | null {
  if (!Array.isArray(value)) return null;
  const chosen = new Set(value.filter(isColumnId));
  if (chosen.size === 0) return null;
  // The symbol identifies the row, so it cannot be turned off.
  return JOURNAL_COLUMNS.filter((column) => column.id === "symbol" || chosen.has(column.id)).map(
    (column) => column.id,
  );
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
    customFrom: isRangeValue(raw.customFrom) ? raw.customFrom : "",
    customTo: isRangeValue(raw.customTo) ? raw.customTo : "",
    privacy: raw.privacy === true,
    selectMode: raw.selectMode === true,
    visibleColumns: parseColumns(raw.visibleColumns),
  };
}

export interface JournalPeriodRange {
  since: number | null;
  until: number;
}

function isRangeValue(value: unknown): value is string {
  return (
    typeof value === "string" &&
    (/^\d{4}-\d{2}-\d{2}$/.test(value) || /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))
  );
}

function parseRangeValue(value: string, endOfDay: boolean): number | null {
  if (!isRangeValue(value)) return null;
  return fromIstInputValue(
    value.length === 10 ? `${value}T${endOfDay ? "23:59" : "00:00"}` : value,
  );
}

function isoDateOf(epoch: number): string {
  return toIstInputValue(epoch).slice(0, 10);
}

export function periodStart(key: JournalPeriod, now = Date.now()): number | null {
  if (key === "all" || key === "custom") return null;
  const date = new Date(now);
  if (key === "ytd") return Date.UTC(date.getUTCFullYear(), 0, 1);
  const days = key === "1w" ? 7 : key === "1m" ? 30 : key === "3m" ? 90 : key === "6m" ? 180 : 365;
  return now - days * 24 * 60 * 60 * 1000;
}

/** Inclusive range for the selected period. Custom dates are IST calendar dates. */
export function periodRange(
  period: JournalPeriod,
  customFrom: string,
  customTo: string,
  now = Date.now(),
): JournalPeriodRange {
  if (period !== "custom") {
    return { since: periodStart(period, now), until: now };
  }

  const fallbackFrom = isoDateOf(now - 30 * 24 * 60 * 60 * 1000);
  const fallbackTo = isoDateOf(now);
  const from = isRangeValue(customFrom) ? customFrom : fallbackFrom;
  const to = isRangeValue(customTo) ? customTo : fallbackTo;
  const [startValue, endValue] = from <= to ? [from, to] : [to, from];
  const start = parseRangeValue(startValue, false) ?? now - 30 * 24 * 60 * 60 * 1000;
  const end = parseRangeValue(endValue, true) ?? now;

  return { since: start, until: end };
}

export function toTradeQuery(settings: JournalSettings): TradeListQuery {
  const field = settings.sortColumn ? sortFieldForColumn(settings.sortColumn) : null;
  const query: TradeListQuery = {
    sort: field
      ? { field, descending: settings.sortDescending }
      : { field: "openedAt", descending: true },
  };

  const symbol = settings.symbolFilter.trim();
  if (symbol !== "") query.symbol = symbol;
  return query;
}
