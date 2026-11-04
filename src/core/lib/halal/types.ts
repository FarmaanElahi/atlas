/** Source status recorded by Zamzam Capital's stock database. */
export type HalalStockStatus = "halal" | "non-halal" | "unverified";

export interface HalalStockResult {
  /** Normalized NSE symbol used for the lookup. */
  symbol: string;
  /** Company name when the source provides one. */
  name: string | null;
  status: HalalStockStatus;
  /** True only when the agency has a definitive halal/non-halal result. */
  verified: boolean;
  /** Agency that supplied the result, or null when no agency record exists. */
  agency: string | null;
  /** Source used for this result. */
  source: string;
  /** Human-readable reason for an unverified result. */
  reason: string | null;
  /** Epoch milliseconds when the lookup completed. */
  checkedAt: number;
}

export interface HalalStockState {
  results: Record<string, HalalStockResult>;
  checkedAt: number | null;
}
