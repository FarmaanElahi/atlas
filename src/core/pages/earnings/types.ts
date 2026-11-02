import type { EarningsEvent, PlatformSymbol } from "@atlas/core/lib/earnings/types";

export type EarningsViewStatus = "loading" | "ready" | "empty" | "error";

export interface EarningsSectionView {
  dateKey: string;
  title: string;
  events: EarningsEvent[];
  collapsed: boolean;
}

export function earningsEventKey(event: EarningsEvent): string {
  return `${event.exchange}\u0000${event.tradingSymbol}\u0000${event.dateKey}`;
}

export function platformSymbolKey(symbol: PlatformSymbol): string {
  return `${symbol.exchange}\u0000${symbol.tradingSymbol}`;
}

export function samePlatformSymbol(
  left: PlatformSymbol | null,
  right: PlatformSymbol | null,
): boolean {
  if (!left || !right) return false;
  return platformSymbolKey(left) === platformSymbolKey(right);
}
