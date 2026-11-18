import { describe, expect, it } from "vitest";
import type { ScanRow } from "@atlas/core/lib/chartink/types";
import type { HalalStockResult, HalalStockStatus } from "@atlas/core/lib/halal/types";
import { filterHalalRows } from "./filter";

function row(tradingSymbol: string): ScanRow {
  return {
    key: `nse:${tradingSymbol}`,
    platform: { exchange: "NSE", tradingSymbol },
    tradingSymbol,
    company: tradingSymbol,
    values: {},
  };
}

function status(symbol: string, value: HalalStockStatus): HalalStockResult {
  return {
    symbol,
    name: symbol,
    status: value,
    verified: value !== "unverified",
    agency: value === "unverified" ? null : "Zamzam",
    source: "test",
    reason: null,
    checkedAt: 1,
  };
}

describe("filterHalalRows", () => {
  const rows = [row("HALAL"), row("HARAM"), row("UNVERIFIED"), row("###"), row("PENDING")];

  it("returns every row when the filter is off", () => {
    expect(filterHalalRows(rows, {}, new Set(), false)).toEqual(rows);
  });

  it("shows halal and unverified rows and hides non-halal rows", () => {
    const statuses = {
      HALAL: status("HALAL", "halal"),
      HARAM: status("HARAM", "non-halal"),
      UNVERIFIED: status("UNVERIFIED", "unverified"),
    };

    expect(filterHalalRows(rows, statuses, new Set(), true)).toEqual([
      rows[0],
      rows[2],
      rows[3],
      rows[4],
    ]);
  });

  it("hides rows whose status is still loading", () => {
    const statuses = { HALAL: status("HALAL", "halal") };

    expect(filterHalalRows(rows, statuses, new Set(["PENDING"]), true)).toEqual([
      rows[0],
      rows[1],
      rows[2],
      rows[3],
    ]);
  });

  it("shows rows without a lookup result after the check finishes", () => {
    const statuses = { HALAL: status("HALAL", "halal") };

    expect(filterHalalRows(rows, statuses, new Set(), true)).toEqual([
      rows[0],
      rows[1],
      rows[2],
      rows[3],
      rows[4],
    ]);
  });
});
