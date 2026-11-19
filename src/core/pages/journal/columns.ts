import type { Trade } from "@atlas/core/lib/journal/types";

export type JournalColumnId =
  | "symbol"
  | "account"
  | "side"
  | "quantity"
  | "avgEntryPrice"
  | "avgExitPrice"
  | "netPnl"
  | "returnPct"
  | "duration";

export type SortField =
  | "symbol"
  | "accountId"
  | "direction"
  | "quantity"
  | "avgEntryPrice"
  | "avgExitPrice"
  | "netPnl"
  | "returnPct"
  | "openedAt"
  | "durationMs";

/** Column tiers, because the host widget bar is often ~330px wide. */
export type JournalLayout = "full" | "compact" | "tiny";

export interface JournalColumn {
  id: JournalColumnId;
  label: string;
  align: "left" | "right";
  sortField: SortField;
}

export const JOURNAL_COLUMNS: readonly JournalColumn[] = [
  { id: "symbol", label: "Symbol", align: "left", sortField: "symbol" },
  { id: "account", label: "Account", align: "left", sortField: "accountId" },
  { id: "side", label: "Side", align: "left", sortField: "direction" },
  { id: "quantity", label: "Qty", align: "right", sortField: "quantity" },
  { id: "avgEntryPrice", label: "Entry", align: "right", sortField: "avgEntryPrice" },
  { id: "avgExitPrice", label: "Exit", align: "right", sortField: "avgExitPrice" },
  { id: "netPnl", label: "Net P&L", align: "right", sortField: "netPnl" },
  { id: "returnPct", label: "Return", align: "right", sortField: "returnPct" },
  { id: "duration", label: "Duration", align: "right", sortField: "durationMs" },
];

const COLUMN_SETS: Record<JournalLayout, readonly JournalColumnId[]> = {
  full: [
    "symbol",
    "account",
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

/**
 * The account column only appears at full width and only when the journal
 * actually holds more than one account.
 */
export function columnsFor(layout: JournalLayout, accountCount: number): JournalColumn[] {
  const ids = COLUMN_SETS[layout].filter(
    (id) => id !== "account" || (accountCount > 1 && layout === "full"),
  );

  return ids.map((id) => {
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

/** Sort field used by the worker for a given column. */
export function sortFieldForColumn(id: JournalColumnId): SortField {
  return columnById(id).sortField;
}

export function sideLabel(trade: Trade): string {
  return trade.direction === "long" ? "Long" : "Short";
}

export function accountLabel(accountId: string): string {
  const separator = accountId.indexOf(":");
  return separator === -1 ? accountId : accountId.slice(separator + 1);
}
