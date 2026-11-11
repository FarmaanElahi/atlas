import { describe, expect, it } from "vitest";
import { buildIpoScanRequest, parseIpoScanResponse } from "./parser";

const now = Date.UTC(2026, 10, 12, 12);
const seconds = now / 1000;

function response(data: unknown[]): unknown {
  return { totalCount: data.length, data };
}

function row(
  symbol: string,
  ticker: string,
  company: string,
  ipoDate: number,
  firstBarTime = ipoDate,
  change: number | null = 1.25,
): unknown {
  return {
    s: symbol,
    d: [
      ticker,
      company,
      123.45,
      change,
      1000,
      1234500,
      firstBarTime,
      "stock",
      ["common"],
      symbol.split(":")[0],
      ipoDate,
      66,
      "63.00 - 67.00",
      12.5,
      229812000,
      802344576,
      3482000,
      true,
      5.5,
      6.6,
    ],
  };
}

describe("IPO scanner parser", () => {
  it("builds a sorted India scan with IPO and first-bar data", () => {
    const request = buildIpoScanRequest();
    expect(request.sort).toEqual({ sortBy: "ipo_offer_date", sortOrder: "desc" });
    expect(request.columns).toEqual(
      expect.arrayContaining([
        "first_bar_time",
        "ipo_offer_date",
        "ipo_offer_price",
        "ipo_deal_amount",
      ]),
    );
    expect(request.markets).toEqual(["india"]);
  });

  it("keeps IPOs within the selected range and normalizes their rows", () => {
    const snapshot = parseIpoScanResponse(
      response([
        row("NSE:NEW", "NEW", "New Listing Ltd", seconds - 2 * 86_400),
        row("BSE:OLD", "OLD", "Old Listing Ltd", seconds - 20 * 86_400),
      ]),
      7,
      now,
    );

    expect(snapshot.range).toBe(7);
    expect(snapshot.rows).toEqual([
      {
        key: "NSE:NEW",
        exchange: "NSE",
        tradingSymbol: "NEW",
        company: "New Listing Ltd",
        firstBarTime: seconds - 2 * 86_400,
        ipoDate: seconds - 2 * 86_400,
        listedAt: "2026-11-10",
        ageDays: 2,
        last: 123.45,
        change: 1.25,
        valueTraded: 1234500,
        listingPerformance: 5.5,
        listingPrice: 116.85,
        offerPrice: 66,
        priceRange: "63.00 - 67.00",
        offerPerformance: 12.5,
        issueAmount: 229812000,
        marketCap: 802344576,
        offeredShares: 3482000,
      },
    ]);
  });

  it("falls back to first bar time when the direct IPO date is missing", () => {
    const snapshot = parseIpoScanResponse(
      response([
        {
          s: "NSE:FALLBACK",
          d: [
            "FALLBACK",
            "Fallback Ltd",
            10,
            1,
            100,
            1000,
            seconds - 86_400,
            "stock",
            ["common"],
            "NSE",
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            false,
            null,
            null,
          ],
        },
      ]),
      7,
      now,
    );

    expect(snapshot.rows[0]).toMatchObject({
      tradingSymbol: "FALLBACK",
      ipoDate: seconds - 86_400,
    });
  });

  it("excludes an upcoming IPO that has no first bar", () => {
    const snapshot = parseIpoScanResponse(
      response([
        {
          s: "NSE:UPCOMING",
          d: [
            "UPCOMING",
            "Upcoming Ltd",
            10,
            1,
            100,
            1000,
            null,
            "stock",
            ["common"],
            "NSE",
            seconds + 86_400,
            100,
            null,
            null,
            null,
            null,
            null,
            true,
          ],
        },
      ]),
      7,
      now,
    );

    expect(snapshot.rows).toEqual([]);
  });

  it("rejects malformed scanner responses", () => {
    expect(() => parseIpoScanResponse({}, 7, now)).toThrow("unexpected");
  });
});
