export type WatchlistStatus = "loading" | "ready" | "empty" | "no-active" | "error";

export type WatchlistRow =
  | { kind: "section"; key: string; title: string; collapsed: boolean }
  | { kind: "symbol"; key: string; symbol: string; hidden: boolean };
