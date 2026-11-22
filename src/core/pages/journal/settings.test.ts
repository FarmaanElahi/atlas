import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS,
  parseSettings,
  periodRange,
  periodStart,
  toTradeQuery,
} from "./settings";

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

  it("parses privacy mode", () => {
    expect(parseSettings({ privacy: true }).privacy).toBe(true);
    expect(parseSettings({}).privacy).toBe(false);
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

describe("periodStart", () => {
  const now = Date.UTC(2026, 5, 15, 12, 0, 0);
  const day = 24 * 60 * 60 * 1000;

  it("maps rolling windows to their exact start", () => {
    expect(periodStart("1w", now)).toBe(now - 7 * day);
    expect(periodStart("1m", now)).toBe(now - 30 * day);
    expect(periodStart("3m", now)).toBe(now - 90 * day);
    expect(periodStart("6m", now)).toBe(now - 180 * day);
    expect(periodStart("1y", now)).toBe(now - 365 * day);
  });

  it("maps YTD to January 1 UTC and all to null", () => {
    expect(periodStart("ytd", now)).toBe(Date.UTC(2026, 0, 1));
    expect(periodStart("all", now)).toBeNull();
  });
});

describe("custom period", () => {
  const now = Date.UTC(2026, 5, 15, 12, 0, 0);

  it("parses custom date fields", () => {
    const parsed = parseSettings({
      period: "custom",
      customFrom: "2026-06-01",
      customTo: "2026-06-10",
    });

    expect(parsed.period).toBe("custom");
    expect(parsed.customFrom).toBe("2026-06-01");
    expect(parsed.customTo).toBe("2026-06-10");
  });

  it("drops an invalid custom date", () => {
    const parsed = parseSettings({ period: "custom", customFrom: "nope", customTo: "2026-06-10" });

    expect(parsed.customFrom).toBe("");
    expect(parsed.customTo).toBe("2026-06-10");
  });

  it("uses the inclusive IST date range", () => {
    const range = periodRange("custom", "2026-06-01", "2026-06-10", now);

    expect(range.since).toBe(Date.parse("2026-06-01T00:00:00+05:30"));
    expect(range.until).toBe(Date.parse("2026-06-10T23:59:00+05:30"));
  });

  it("uses exact IST times when supplied", () => {
    const range = periodRange("custom", "2026-06-01T09:15", "2026-06-01T15:30", now);

    expect(range.since).toBe(Date.parse("2026-06-01T09:15:00+05:30"));
    expect(range.until).toBe(Date.parse("2026-06-01T15:30:00+05:30"));
  });

  it("swaps a reversed range and falls back to the last 30 days", () => {
    const swapped = periodRange("custom", "2026-06-10", "2026-06-01", now);
    expect(swapped.since).toBe(Date.parse("2026-06-01T00:00:00+05:30"));
    expect(swapped.until).toBe(Date.parse("2026-06-10T23:59:00+05:30"));

    const fallback = periodRange("custom", "", "", now);
    expect(fallback.since).toBe(Date.parse("2026-05-16T00:00:00+05:30"));
    expect(fallback.until).toBe(Date.parse("2026-06-15T23:59:00+05:30"));
  });

  it("keeps presets ending now", () => {
    const range = periodRange("1w", "", "", now);
    expect(range.since).toBe(now - 7 * 24 * 60 * 60 * 1000);
    expect(range.until).toBe(now);
  });
});
