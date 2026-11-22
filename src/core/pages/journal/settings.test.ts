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
      symbolFilter: "infy",
      tab: "executions",
    });

    expect(parsed).toMatchObject({
      sortColumn: "netPnl",
      sortDescending: false,
      symbolFilter: "infy",
      tab: "executions",
    });
  });

  it("drops an unknown column and an unknown tab", () => {
    const parsed = parseSettings({ sortColumn: "not-a-column", tab: "unknown" });

    expect(parsed.sortColumn).toBeNull();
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

  it("maps a column and passes the symbol filter", () => {
    const query = toTradeQuery({
      ...DEFAULT_SETTINGS,
      sortColumn: "netPnl",
      sortDescending: false,
      symbolFilter: " infy ",
    });

    expect(query.sort).toEqual({ field: "netPnl", descending: false });
    expect(query.symbol).toBe("infy");
  });

  it("falls back to openedAt for a display-only column", () => {
    const query = toTradeQuery({ ...DEFAULT_SETTINGS, sortColumn: "allocPct" });

    expect(query.sort).toEqual({ field: "openedAt", descending: true });
  });
});
