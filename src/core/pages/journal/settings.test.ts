import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, parseSettings, toTradeQuery } from "./settings";

describe("parseSettings", () => {
  it("falls back to defaults for an absent record", () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings("nonsense")).toEqual(DEFAULT_SETTINGS);
  });

  it("keeps a valid record", () => {
    const parsed = parseSettings({
      sortColumn: "netPnl",
      sortDescending: false,
      accountIds: ["zerodha:A"],
      tab: "executions",
    });

    expect(parsed).toMatchObject({
      sortColumn: "netPnl",
      sortDescending: false,
      accountIds: ["zerodha:A"],
      tab: "executions",
    });
  });

  it("drops an unknown column and a malformed account list", () => {
    const parsed = parseSettings({
      sortColumn: "not-a-column",
      accountIds: [1, 2],
      tab: "unknown",
    });

    expect(parsed.sortColumn).toBeNull();
    expect(parsed.accountIds).toBeNull();
    expect(parsed.tab).toBe("trades");
  });
});

describe("toTradeQuery", () => {
  it("defaults to newest first when no column is chosen", () => {
    expect(toTradeQuery(DEFAULT_SETTINGS).sort).toEqual({
      field: "openedAt",
      descending: true,
    });
  });

  it("maps a column to its sort field", () => {
    const query = toTradeQuery({
      ...DEFAULT_SETTINGS,
      sortColumn: "netPnl",
      sortDescending: false,
      accountIds: ["zerodha:A"],
    });

    expect(query.sort).toEqual({ field: "netPnl", descending: false });
    expect(query.accountIds).toEqual(["zerodha:A"]);
  });
});
