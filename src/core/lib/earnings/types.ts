export interface PlatformSymbol {
  exchange: string;
  tradingSymbol: string;
}

export interface ResolvedPlatformSymbol extends PlatformSymbol {
  hostSymbol: string;
  name: string;
  description: string;
  logoUrls: string[];
}

export interface EarningsEvent {
  exchange: string;
  tradingSymbol: string;
  company: string;
  /** IST calendar date as "YYYY-MM-DD". */
  dateKey: string;
  status: "scheduled" | "announced";
  /** ISO UTC timestamp of the results filing, or null while pending. */
  announcedAt: string | null;
  /** Board-meeting description or filing note. */
  note: string;
}

export interface EarningsCalendar {
  events: EarningsEvent[];
  fetchedAt: number;
  /** True when a refresh failed and the last good copy is being served. */
  stale?: boolean;
}

export interface EarningsCacheRecord {
  version: number;
  fetchedAt: number;
  /** IST day the fetch happened on. */
  fetchedDay: string;
  events: EarningsEvent[];
}

export interface EarningsDayGroup {
  dateKey: string;
  events: EarningsEvent[];
}

export type EarningsStatus = "starting" | "ready" | "unavailable";

export interface EarningsState {
  status: EarningsStatus;
  market: "NSE";
  events: EarningsEvent[];
  fetchedAt: number | null;
  stale: boolean;
  loading: boolean;
  error: string | null;
}
