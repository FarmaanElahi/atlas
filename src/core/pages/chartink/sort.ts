import type { ScanRow } from "@atlas/core/lib/chartink/types";

export interface ChartInkSortState {
  key: string;
  direction: "asc" | "desc";
}

function valueOf(row: ScanRow, key: string): unknown {
  if (key === "symbol") return `${row.tradingSymbol} ${row.company}`;
  return row.values[key];
}

function compare(a: unknown, b: unknown): number {
  if (a === b) return 0;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), "en-IN", { numeric: true });
}

/** Sort a copy while preserving the ChartInk order for equal values. */
export function sortScanRows(rows: readonly ScanRow[], sort: ChartInkSortState | null): ScanRow[] {
  if (!sort) return [...rows];

  return rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => {
      const left = valueOf(a.row, sort.key);
      const right = valueOf(b.row, sort.key);
      if (left === null || left === undefined) {
        return right === null || right === undefined ? a.index - b.index : 1;
      }
      if (right === null || right === undefined) return -1;

      const result = compare(left, right);
      if (result === 0) return a.index - b.index;
      return sort.direction === "asc" ? result : -result;
    })
    .map((entry) => entry.row);
}
