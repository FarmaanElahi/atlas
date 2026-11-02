import type { ResolvedSymbol } from "../../../../types/symbols";

export type WatchlistRow =
  | { kind: "section"; title: string; collapsed: boolean }
  | { kind: "symbol"; symbol: string; resolved: ResolvedSymbol | null };

export type WatchlistStatus = "loading" | "ready" | "empty" | "error";
