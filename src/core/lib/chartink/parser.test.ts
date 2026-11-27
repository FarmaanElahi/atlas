import { describe, expect, it } from "vitest";
import { parseChartInkPage, parseChartInkResults, parseChartInkScanUrl } from "./parser";

function scanPage(overrides: Record<string, unknown> = {}): string {
  const payload = {
    id: 11512180,
    name: "CommittedBuyinG",
    slug: "committedbuying-201",
    atlas_query: "( {cash} ( latest close >= 10 ) )",
    hide_filters: false,
    hide_columns: false,
    ...overrides,
  };
  const attribute = JSON.stringify(payload).replaceAll("&", "&amp;").replaceAll('"', "&quot;");
  return `<html><head><meta name="csrf-token" content="token-123"></head><body><scanner :scan-json="${attribute}"></scanner></body></html>`;
}

describe("parseChartInkScanUrl", () => {
  it("canonicalizes a ChartInk screener URL", () => {
    expect(parseChartInkScanUrl("https://chartink.com/screener/committedbuying-201?foo=1")).toEqual(
      {
        url: "https://chartink.com/screener/committedbuying-201",
        slug: "committedbuying-201",
      },
    );
  });

  it("rejects other hosts and page types", () => {
    expect(() => parseChartInkScanUrl("https://example.com/screener/test")).toThrow("chartink.com");
    expect(() => parseChartInkScanUrl("https://chartink.com/watchlist/test")).toThrow("/screener/");
  });
});

describe("parseChartInkPage", () => {
  it("reads the scan identity, query, and CSRF token", () => {
    expect(parseChartInkPage(scanPage(), "committedbuying-201")).toMatchObject({
      csrfToken: "token-123",
      scan: {
        externalId: "11512180",
        slug: "committedbuying-201",
        name: "CommittedBuyinG",
        query: "( {cash} ( latest close >= 10 ) )",
        hideFilters: false,
        hideColumns: false,
      },
    });
  });

  it("builds ChartInk's configured column clause", () => {
    const atlas = {
      columns: {
        children: [
          { name: "close", isEnabled: true, field: { measure: { value: "close" } } },
          { name: "%_change", isEnabled: true, field: { measure: { value: "%_change" } } },
          {
            name: "Turnover",
            isEnabled: true,
            field: {
              measure: { value: "volume" },
              operation: { value: "*", field: { measure: { value: "vwap" } } },
            },
          },
          { name: "open", isEnabled: true, field: { measure: { value: "open" } } },
          { name: "low", isEnabled: true, field: { measure: { value: "low" } } },
          { name: "high", isEnabled: true, field: { measure: { value: "high" } } },
          { name: "hidden", isEnabled: false, field: { measure: { value: "close" } } },
        ],
      },
    };

    const result = parseChartInkPage(
      scanPage({ atlas_json: JSON.stringify(atlas) }),
      "committedbuying-201",
    );

    expect(result.scan.columnClause).toBe(
      `Daily Close as 'close', Daily "close - 1 candle ago close / 1 candle ago close * 100" as '%_change', Daily Volume * Daily VWAP as 'Turnover', Daily Open as 'open', Daily Low as 'low', Daily High as 'high'`,
    );
  });

  it("keeps a hidden scan's run token", () => {
    expect(
      parseChartInkPage(scanPage({ atlas_query: "", hide_filters: true, scan_run_token: "abc" })),
    ).toMatchObject({
      scan: {
        query: null,
        scanRunToken: "abc",
        hideFilters: true,
      },
    });
  });

  it("rejects a page that does not match the URL slug", () => {
    expect(() => parseChartInkPage(scanPage(), "another-scan")).toThrow("did not match");
  });

  it("rejects a page without an embedded scan", () => {
    expect(() => parseChartInkPage("<html></html>")).toThrow("scan definition");
  });
});

describe("parseChartInkResults", () => {
  const scan = {
    externalId: "11512180",
    slug: "committedbuying-201",
    name: "CommittedBuyinG",
  };

  it("normalizes rows and columns from the ChartInk response", () => {
    const result = parseChartInkResults(
      {
        data: [
          {
            sr: 1,
            nsecode: "DIXON",
            name: "Dixon Technologies Ltd",
            bsecode: "540699",
            close: 12319,
            per_chg: 11.99,
            volume: 1631850,
            "default-percent-change-conditional-filters-color": 1,
          },
          {
            sr: 2,
            nsecode: "MUTHOOTFIN",
            name: "Muthoot Finance Limited",
            bsecode: "533398",
            close: 2514.7,
            per_chg: 4.41,
            volume: 2121627,
          },
        ],
      },
      scan,
      100,
    );

    expect(result).toMatchObject({
      externalId: "11512180",
      slug: "committedbuying-201",
      name: "CommittedBuyinG",
      fetchedAt: 100,
    });
    expect(result.columns).toEqual([
      { key: "close", label: "Close", kind: "number" },
      { key: "per_chg", label: "Chg%", kind: "percent" },
      { key: "volume", label: "Volume", kind: "volume" },
    ]);
    expect(result.rows[0]).toEqual({
      key: "nse:DIXON",
      platform: { exchange: "NSE", tradingSymbol: "DIXON" },
      tradingSymbol: "DIXON",
      company: "Dixon Technologies Ltd",
      values: {
        close: 12319,
        per_chg: 11.99,
        volume: 1631850,
      },
    });
  });

  it("keeps a BSE-only row visible without an NSE identity", () => {
    const result = parseChartInkResults(
      {
        data: [
          {
            sr: 1,
            nsecode: null,
            name: "BSE Only",
            bsecode: "540699",
            close: 100,
          },
        ],
      },
      scan,
    );

    expect(result.rows[0]).toMatchObject({
      key: "bse:540699",
      platform: null,
      tradingSymbol: "540699",
      company: "BSE Only",
    });
  });

  it("throws ChartInk's scan error", () => {
    expect(() => parseChartInkResults({ scan_error: "Too many stocks" }, scan)).toThrow(
      "Too many stocks",
    );
  });

  it("returns empty columns and rows for an empty result", () => {
    expect(parseChartInkResults({ data: [] }, scan, 100)).toMatchObject({
      columns: [],
      rows: [],
      fetchedAt: 100,
    });
  });
});
