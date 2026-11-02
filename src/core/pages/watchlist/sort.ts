import type { WatchlistSortState, WatchlistSortValues } from "./types";

interface SortEntry {
  symbol: string;
  order: number;
}

export function sortWatchlistSymbols(
  symbols: string[],
  sort: WatchlistSortState | null,
  values: WatchlistSortValues,
): string[] {
  if (!sort) return symbols;

  const sorted: string[] = [];
  let group: SortEntry[] = [];

  const flush = (): void => {
    if (!group.length) return;
    group.sort((a, b) => compareEntries(a, b, sort, values));
    sorted.push(...group.map((entry) => entry.symbol));
    group = [];
  };

  symbols.forEach((symbol, order) => {
    if (symbol.startsWith("###")) {
      flush();
      sorted.push(symbol);
      return;
    }
    group.push({ symbol, order });
  });
  flush();

  return sorted;
}

function compareEntries(
  a: SortEntry,
  b: SortEntry,
  sort: WatchlistSortState,
  values: WatchlistSortValues,
): number {
  const direction = sort.direction === "asc" ? 1 : -1;
  const aValue = values[a.symbol];
  const bValue = values[b.symbol];

  if (sort.key === "symbol") {
    const aLabel = typeof aValue === "string" ? aValue : a.symbol;
    const bLabel = typeof bValue === "string" ? bValue : b.symbol;
    const compared = aLabel.localeCompare(bLabel, undefined, {
      sensitivity: "base",
      numeric: true,
    });
    return compared === 0 ? a.order - b.order : compared * direction;
  }

  if (typeof aValue !== "number" || typeof bValue !== "number") {
    if (typeof aValue === "number") return -1;
    if (typeof bValue === "number") return 1;
    return a.order - b.order;
  }

  const compared = aValue - bValue;
  return compared === 0 ? a.order - b.order : compared * direction;
}
