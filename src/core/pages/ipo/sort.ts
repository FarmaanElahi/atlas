import type { IpoColumnKey } from "@atlas/core/lib/ipo/columns";
import type { IpoRow } from "@atlas/core/lib/ipo/types";

export type IpoSortKey = "symbol" | IpoColumnKey;

export interface IpoSortState {
  key: IpoSortKey;
  direction: "asc" | "desc";
}

function valueOf(row: IpoRow, key: IpoSortKey): string | number | null {
  switch (key) {
    case "symbol":
      return `${row.tradingSymbol} ${row.company}`;
    case "listed":
      return row.ipoDate;
    case "last":
      return row.last;
    case "change":
      return row.change;
    case "sinceListing":
      return row.listingPerformance;
    case "sinceIpo":
      return row.offerPerformance;
    case "issue":
      return row.issueAmount;
  }
}

function compare(left: string | number, right: string | number): number {
  if (typeof left === "number" && typeof right === "number") return left - right;
  return String(left).localeCompare(String(right), "en-IN", { numeric: true });
}

/** Sort a copy while preserving scanner order for equal values. */
export function sortIpoRows(rows: readonly IpoRow[], sort: IpoSortState | null): IpoRow[] {
  if (!sort) return [...rows];

  return rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => {
      const left = valueOf(a.row, sort.key);
      const right = valueOf(b.row, sort.key);
      if (left === null) {
        return right === null ? a.index - b.index : 1;
      }
      if (right === null) return -1;

      const result = compare(left, right);
      if (result === 0) return a.index - b.index;
      return sort.direction === "asc" ? result : -result;
    })
    .map((entry) => entry.row);
}
