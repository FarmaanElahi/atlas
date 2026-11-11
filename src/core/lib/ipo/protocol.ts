export const IPO_REQUEST = "atlas:ipo:request";
export const IPO_RESPONSE = "atlas:ipo:response";
export const IPO_RPC_TIMEOUT_MS = 45_000;
export const IPO_SCAN_URL =
  "https://scanner.tradingview.com/india/scan?label-product=popup-screener-stock-table";

export const IPO_RANGE_KEY = "atlas.ipo.v1.range";
export const IPO_COLUMNS_KEY = "atlas.ipo.v1.hiddenColumns";
export const IPO_WIDTHS_KEY = "atlas.ipo.v1.columnWidths";
export const IPO_DEFAULT_RANGE = 7;
export const IPO_RANGES = [3, 7, 15, 30, 90, 180, 365] as const;
export type IpoRange = (typeof IPO_RANGES)[number];

export function isIpoRange(value: unknown): value is IpoRange {
  return typeof value === "number" && IPO_RANGES.includes(value as IpoRange);
}
