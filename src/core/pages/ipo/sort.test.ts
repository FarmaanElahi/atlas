import { describe, expect, it } from "vitest";
import type { IpoRow } from "@atlas/core/lib/ipo/types";
import { sortIpoRows } from "./sort";

function row(ticker: string, last: number | null, age: number): IpoRow {
  return {
    key: `NSE:${ticker}`,
    exchange: "NSE",
    tradingSymbol: ticker,
    company: `${ticker} Ltd`,
    firstBarTime: age,
    ipoDate: age,
    listedAt: "2026-11-10",
    ageDays: age,
    last,
    change: null,
    valueTraded: null,
    listingPerformance: null,
    listingPrice: null,
    offerPrice: null,
    priceRange: null,
    offerPerformance: null,
    issueAmount: null,
    marketCap: null,
    offeredShares: null,
  };
}

describe("IPO sorting", () => {
  const rows = [row("B", 20, 3), row("A", null, 1), row("C", 10, 2)];

  it("sorts numeric columns in either direction with nulls last", () => {
    expect(sortIpoRows(rows, { key: "last", direction: "asc" }).map((item) => item.last)).toEqual([
      10,
      20,
      null,
    ]);
    expect(sortIpoRows(rows, { key: "last", direction: "desc" }).map((item) => item.last)).toEqual([
      20,
      10,
      null,
    ]);
  });

  it("sorts the symbol and listing age", () => {
    expect(
      sortIpoRows(rows, { key: "symbol", direction: "asc" }).map((item) => item.tradingSymbol),
    ).toEqual(["A", "B", "C"]);
    expect(
      sortIpoRows(rows, { key: "listed", direction: "desc" }).map((item) => item.tradingSymbol),
    ).toEqual(["B", "C", "A"]);
  });
});
