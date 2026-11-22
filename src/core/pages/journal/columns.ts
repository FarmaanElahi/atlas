import type { TradeSortField, TradeSummary } from "@atlas/core/lib/journal/trade";

export type JournalColumnId =
  | "symbol"
  | "side"
  | "quantity"
  | "avgEntryPrice"
  | "avgExitPrice"
  | "netPnl"
  | "returnPct"
  | "allocPct"
  | "rocPct"
  | "duration";

/** Column tiers, because the host widget bar is often ~330px wide. */
export type JournalLayout = "full" | "compact" | "tiny";

export interface JournalColumn {
  id: JournalColumnId;
  label: string;
  align: "left" | "right";
  /** Null for derived performance columns, which cannot be sorted yet. */
  sortField: TradeSortField | null;
  /** Grid track used when this column is visible. */
  width: string;
}

export const JOURNAL_COLUMNS: readonly JournalColumn[] = [
  {
    id: "symbol",
    label: "Symbol",
    align: "left",
    sortField: "symbol",
    width: "minmax(72px, 1.4fr)",
  },
  { id: "side", label: "Side", align: "left", sortField: "direction", width: "36px" },
  { id: "quantity", label: "Qty", align: "right", sortField: "openedAt", width: "34px" },
  { id: "avgEntryPrice", label: "Entry", align: "right", sortField: "openedAt", width: "56px" },
  { id: "avgExitPrice", label: "Exit", align: "right", sortField: "openedAt", width: "56px" },
  {
    id: "netPnl",
    label: "Net P&L",
    align: "right",
    sortField: "netPnl",
    width: "minmax(64px, 0.9fr)",
  },
  { id: "returnPct", label: "Return", align: "right", sortField: "returnPct", width: "54px" },
  { id: "allocPct", label: "Alloc", align: "right", sortField: null, width: "48px" },
  { id: "rocPct", label: "ROC", align: "right", sortField: null, width: "46px" },
  { id: "duration", label: "Duration", align: "right", sortField: "durationMs", width: "58px" },
];

/** Canonical order, so a stored selection cannot reorder the table. */
export function orderColumns(ids: readonly string[]): JournalColumn[] {
  const chosen = new Set(ids);
  return JOURNAL_COLUMNS.filter((column) => chosen.has(column.id));
}

const COLUMN_SETS: Record<JournalLayout, readonly JournalColumnId[]> = {
  full: [
    "symbol",
    "side",
    "quantity",
    "avgEntryPrice",
    "avgExitPrice",
    "netPnl",
    "returnPct",
    "allocPct",
    "rocPct",
    "duration",
  ],
  compact: ["symbol", "side", "quantity", "netPnl", "returnPct"],
  tiny: ["symbol", "quantity", "netPnl"],
};

export function layoutForWidth(width: number): JournalLayout {
  if (width < 300) return "tiny";
  if (width < 520) return "compact";
  return "full";
}

export function columnsFor(layout: JournalLayout): JournalColumn[] {
  return COLUMN_SETS[layout].map((id) => columnById(id));
}

/**
 * Null means the trader has not chosen columns, so the panel width decides.
 * Once they choose, that set is used at every width, shared by all journals.
 */
export function columnsForSelection(
  layout: JournalLayout,
  visible: readonly JournalColumnId[] | null,
): JournalColumn[] {
  return visible ? orderColumns(visible) : columnsFor(layout);
}

export function columnById(id: JournalColumnId): JournalColumn {
  const column = JOURNAL_COLUMNS.find((item) => item.id === id);
  if (!column) throw new Error(`Unknown journal column: ${id}`);
  return column;
}

export function sortFieldForColumn(id: JournalColumnId): TradeSortField | null {
  return columnById(id).sortField;
}

export function sideLabel(summary: TradeSummary): string {
  return summary.trade.direction === "long" ? "Long" : "Short";
}

export function accountLabel(accountId: string): string {
  const separator = accountId.indexOf(":");
  return separator === -1 ? accountId : accountId.slice(separator + 1);
}
