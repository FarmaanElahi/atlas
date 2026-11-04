import { describe, expect, it } from "vitest";
import { normalizeHalalSymbol, parseHalalStockList, parseZamzamRowsResponse } from "./parser";

describe("halal parser", () => {
  it("normalizes host symbols", () => {
    expect(normalizeHalalSymbol(" nse:tcs ")).toBe("TCS");
    expect(normalizeHalalSymbol("BSE:500530")).toBe("500530");
    expect(normalizeHalalSymbol("bad symbol!")).toBeNull();
    expect(normalizeHalalSymbol("")).toBeNull();
  });

  it("parses the halal stock table", () => {
    const html = `
      <table>
        <thead><tr><td>Sr.</td><td>Stock Name</td><td>Ticker</td></tr></thead>
        <tbody>
          <tr class="row-1"><td>1</td><td>3M India Limited</td><td>3MINDIA</td></tr>
          <tr class="row-2"><td>2</td><td>Aarti Drugs &amp; Chemicals</td><td> aartidrugs </td></tr>
          <tr class="row-3"><td>3</td><td>3M India Limited duplicate</td><td>3MINDIA</td></tr>
        </tbody>
      </table>`;

    expect(parseHalalStockList(html)).toEqual([
      { symbol: "3MINDIA", name: "3M India Limited" },
      { symbol: "AARTIDRUGS", name: "Aarti Drugs & Chemicals" },
    ]);
  });

  it("parses the screener's public JSON rows", () => {
    const response = [
      {
        ticker: "reliance",
        companyName: "Reliance Industries Limited",
        status: false,
        sector: "Petroleum Products",
      },
      {
        ticker: "TCS",
        companyName: "TATA CONSULTANCY SERVICES LIMITED",
        status: true,
      },
      {
        ticker: "UNKNOWN",
        companyName: "Unknown Company",
        status: null,
      },
      {
        ticker: "TCS",
        companyName: "Duplicate",
        status: false,
      },
    ];

    expect(parseZamzamRowsResponse(response)).toEqual([
      { symbol: "RELIANCE", name: "Reliance Industries Limited", status: "NON_COMPLIANT" },
      { symbol: "TCS", name: "TATA CONSULTANCY SERVICES LIMITED", status: "COMPLIANT" },
      { symbol: "UNKNOWN", name: "Unknown Company", status: "UNKNOWN" },
    ]);
  });

  it("rejects an unexpected screener response", () => {
    expect(() => parseZamzamRowsResponse({ rows: [] })).toThrow("unexpected");
  });
});
