import type { TradeSortField, TradeSummary } from "@atlas/core/lib/journal/trade";

export type JournalColumnId =
  | "symbol"
  | "side"
  | "quantity"
  | "avgEntryPrice"
  | "avgExitPrice"
  | "netPnl"
  | "returnPct"
  | "duration";

/** Column tiers, because the host widget bar is often ~330px wide. */
export type JournalLayout = "full" | "compact" | "tiny";

export interface JournalColumn {
  id: JournalColumnId;
  label: string;
  align: "left" | "right";
  sortField: TradeSortField;
}

export const JOURNAL_COLUMNS: readonly JournalColumn[] = [
  { id: "symbol", label: "Symbol", align: "left", sortField: "symbol" },
  { id: "side", label: "Side", align: "left", sortField: "direction" },
  { id: "quantity", label: "Qty", align: "right", sortField: "openedAt" },
  { id: "avgEntryPrice", label: "Entry", align: "right", sortField: "openedAt" },
  { id: "avgExitPrice", label: "Exit", align: "right", sortField: "openedAt" },
  { id: "netPnl", label: "Net P&L", align: "right", sortField: "netPnl" },
  { id: "returnPct", label: "Return", align: "right", sortField: "returnPct" },
  { id: "duration", label: "Duration", align: "right", sortField: "durationMs" },
];

const COLUMN_SETS: Record<JournalLayout, readonly JournalColumnId[]> = {
  full: [
    "symbol",
    "side",
    "quantity",
    "avgEntryPrice",
    "avgExitPrice",
    "netPnl",
    "returnPct",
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
  return COLUMN_SETS[layout].map((id) => {
    const column = JOURNAL_COLUMNS.find((item) => item.id === id);
    if (!column) throw new Error(`Unknown journal column: ${id}`);
    return column;
  });
}

export function columnById(id: JournalColumnId): JournalColumn {
  const column = JOURNAL_COLUMNS.find((item) => item.id === id);
  if (!column) throw new Error(`Unknown journal column: ${id}`);
  return column;
}

export function sortFieldForColumn(id: JournalColumnId): TradeSortField {
  return columnById(id).sortField;
}

export function sideLabel(summary: TradeSummary): string {
  return summary.trade.direction === "long" ? "Long" : "Short";
}

export function accountLabel(accountId: string): string {
  const separator = accountId.indexOf(":");
  return separator === -1 ? accountId : accountId.slice(separator + 1);
}
