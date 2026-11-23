import { describe, expect, it } from "vitest";
import { fitWatchlistColumns } from "./layout";

const allOn = { last: true, change: true, changePercent: true, turnover: true };

describe("watchlist column fit", () => {
  it("keeps every selected column when the row fits them", () => {
    expect(fitWatchlistColumns(allOn, 401)).toEqual(allOn);
    expect(fitWatchlistColumns(allOn, 384)).toEqual(allOn);
  });

  it("drops turnover first, then change, then change percent", () => {
    expect(fitWatchlistColumns(allOn, 383)).toEqual({
      last: true,
      change: true,
      changePercent: true,
      turnover: false,
    });
    expect(fitWatchlistColumns(allOn, 280)).toEqual({
      last: true,
      change: false,
      changePercent: true,
      turnover: false,
    });
    expect(fitWatchlistColumns(allOn, 220)).toEqual({
      last: true,
      change: false,
      changePercent: false,
      turnover: false,
    });
  });

  it("keeps a selected turnover when it is the only numeric column", () => {
    const onlyTurnover = {
      last: false,
      change: false,
      changePercent: false,
      turnover: true,
    };
    expect(fitWatchlistColumns(onlyTurnover, 240)).toEqual(onlyTurnover);
  });

  it("never turns on a column the user hid", () => {
    const saved = { last: false, change: false, changePercent: true, turnover: false };
    for (const width of [200, 300, 401, 800]) {
      const fitted = fitWatchlistColumns(saved, width);
      expect(fitted.last).toBe(false);
      expect(fitted.change).toBe(false);
      expect(fitted.turnover).toBe(false);
    }
  });
});
