import type { ResolvedSymbol } from "../../../../types/symbols";

export type WatchlistRow =
  | { kind: "section"; title: string; collapsed: boolean; hidden?: boolean }
  | { kind: "symbol"; symbol: string; resolved: ResolvedSymbol | null; hidden?: boolean };

export type WatchlistStatus = "loading" | "ready" | "empty" | "no-active" | "error";
