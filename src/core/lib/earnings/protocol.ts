import type { EarningsCalendar } from "./types";

export const EARNINGS_REQUEST = "atlas:earnings:request";
export const EARNINGS_RESPONSE = "atlas:earnings:response";
export const EARNINGS_CHANGED = "atlas:earnings:changed";

export const EARNINGS_CACHE_KEY = "atlas.earnings.v1.cache";
export const EARNINGS_CACHE_VERSION = 1;
export const EARNINGS_WINDOW_DAYS = 45;
export const EARNINGS_RPC_TIMEOUT_MS = 60_000;

export interface EarningsChangedEvent {
  type: typeof EARNINGS_CHANGED;
  calendar: EarningsCalendar;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function isEarningsChanged(value: unknown): value is EarningsChangedEvent {
  return isRecord(value) && value.type === EARNINGS_CHANGED && isRecord(value.calendar);
}
