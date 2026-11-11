import type { IpoRange } from "./protocol";
import type { IpoRow, IpoSnapshot } from "./types";

const SCANNER_COLUMNS = [
  "name",
  "description",
  "close",
  "change",
  "volume",
  "Value.Traded",
  "first_bar_time",
  "type",
  "typespecs",
  "exchange",
  "ipo_offer_date",
  "ipo_offer_price",
  "ipo_price_range",
  "ipo_offer_price_performance",
  "ipo_deal_amount",
  "ipo_market_cap",
  "ipo_offered_shares",
  "has_ipo_data",
  "Perf.All",
  "Perf.All_abs",
] as const;

const DAY_MS = 86_400_000;

export interface IpoScanRequest {
  columns: string[];
  ignore_unknown_fields: boolean;
  options: { lang: string };
  range: [number, number];
  sort: { sortBy: string; sortOrder: "asc" | "desc" };
  markets: string[];
  filter2: {
    operator: "and";
    operands: Array<{
      operation: {
        operator: "and";
        operands: Array<{
          expression: {
            left: string;
            operation: "equal" | "has";
            right: string | string[] | boolean;
          };
        }>;
      };
    }>;
  };
}

/** Build the TradingView scanner request used by the IPO page. */
export function buildIpoScanRequest(): IpoScanRequest {
  return {
    columns: [...SCANNER_COLUMNS],
    ignore_unknown_fields: false,
    options: { lang: "en" },
    range: [0, 2000],
    sort: { sortBy: "ipo_offer_date", sortOrder: "desc" },
    markets: ["india"],
    filter2: {
      operator: "and",
      operands: [
        {
          operation: {
            operator: "and",
            operands: [
              {
                expression: { left: "type", operation: "equal", right: "stock" },
              },
              {
                expression: { left: "typespecs", operation: "has", right: ["common"] },
              },
              {
                expression: { left: "has_ipo_data", operation: "equal", right: true },
              },
            ],
          },
        },
      ],
    },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function textValue(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function istDateKey(timestampMs: number): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(timestampMs));
}

/** Normalize TradingView scanner rows into the rows shown by the IPO page. */
export function parseIpoScanResponse(
  value: unknown,
  range: IpoRange,
  now = Date.now(),
): IpoSnapshot {
  if (!isRecord(value) || !Array.isArray(value.data)) {
    throw new Error("The IPO scanner returned an unexpected response.");
  }

  const cutoff = now / 1000 - range * (DAY_MS / 1000);
  const rows = new Map<string, IpoRow>();

  for (const item of value.data) {
    if (!isRecord(item) || typeof item.s !== "string" || !Array.isArray(item.d)) continue;

    const symbol = item.s.trim();
    const values = item.d;
    const exchange = textValue(values[9])?.toUpperCase() ?? "";
    const ticker = textValue(values[0])?.toUpperCase() ?? "";
    const firstBarTime = finiteNumber(values[6]);
    const ipoDate = finiteNumber(values[10]) ?? firstBarTime;
    if (!exchange || !ticker || firstBarTime === null || ipoDate === null) continue;

    // Only symbols that have actually started trading. Upcoming IPO entries
    // may expose an offer date but no first bar.
    if (firstBarTime > now / 1000 || ipoDate > now / 1000 || ipoDate < cutoff) continue;

    const key = `${exchange}:${ticker}`;
    if (rows.has(key)) continue;

    const last = finiteNumber(values[2]);
    const listingAbs = finiteNumber(values[19]);
    const listingPrice =
      last !== null && listingAbs !== null ? Math.round((last - listingAbs) * 100) / 100 : null;
    const offerPrice = finiteNumber(values[11]);
    const offerPerformance =
      finiteNumber(values[13]) ??
      (last !== null && offerPrice !== null && offerPrice !== 0
        ? ((last - offerPrice) / offerPrice) * 100
        : null);
    const ipoMs = ipoDate * 1000;
    rows.set(key, {
      key,
      exchange,
      tradingSymbol: ticker,
      company: textValue(values[1]) ?? symbol,
      firstBarTime,
      ipoDate,
      listedAt: istDateKey(ipoMs),
      ageDays: Math.max(0, Math.floor((now - ipoMs) / DAY_MS)),
      last,
      change: finiteNumber(values[3]),
      valueTraded: finiteNumber(values[5]),
      listingPerformance: finiteNumber(values[18]),
      listingPrice,
      offerPrice,
      priceRange: textValue(values[12]),
      offerPerformance,
      issueAmount: finiteNumber(values[14]),
      marketCap: finiteNumber(values[15]),
      offeredShares: finiteNumber(values[16]),
    });
  }

  return {
    rows: [...rows.values()].sort((a, b) => b.ipoDate - a.ipoDate),
    fetchedAt: now,
    range,
  };
}
