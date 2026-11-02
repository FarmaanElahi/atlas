import { describe, expect, it } from "vitest";
import type { ScanRow } from "@atlas/core/lib/chartink/types";
import { sortScanRows } from "./sort";

function row(key: string, close: number | null): ScanRow {
  return {
    key,
    platform: { exchange: "NSE", tradingSymbol: key },
    tradingSymbol: key,
    company: key,
    values: { close },
  };
}

describe("sortScanRows", () => {
  it("preserves source order until a sort is chosen", () => {
    const rows = [row("B", 2), row("A", 1)];
    expect(sortScanRows(rows, null).map((item) => item.key)).toEqual(["B", "A"]);
  });

  it("sorts numbers in both directions and keeps missing values last", () => {
    const rows = [row("B", 2), row("A", null), row("C", 1)];

    expect(sortScanRows(rows, { key: "close", direction: "asc" }).map((item) => item.key)).toEqual([
      "C",
      "B",
      "A",
    ]);
    expect(sortScanRows(rows, { key: "close", direction: "desc" }).map((item) => item.key)).toEqual(
      ["B", "C", "A"],
    );
  });

  it("sorts the identity column by ticker and company", () => {
    const rows = [row("B", 1), row("A", 1)];
    expect(sortScanRows(rows, { key: "symbol", direction: "asc" }).map((item) => item.key)).toEqual(
      ["A", "B"],
    );
  });
});
