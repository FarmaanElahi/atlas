import type { WatchlistColumnKey } from "@atlas/core/lib/watchlist/watchlist";

export type WatchlistStatus = "loading" | "ready" | "empty" | "no-active" | "error";

export type WatchlistRow =
  | { kind: "section"; key: string; title: string; collapsed: boolean }
  | { kind: "symbol"; key: string; symbol: string; hidden: boolean };

export type WatchlistSortKey = "symbol" | "color" | WatchlistColumnKey;

export interface WatchlistSortState {
  key: WatchlistSortKey;
  direction: "asc" | "desc";
}

export type WatchlistSortValues = Record<string, string | number | null>;
