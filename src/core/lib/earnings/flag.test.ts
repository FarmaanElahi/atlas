import { describe, expect, it } from "vitest";
import { isEarningsWithinTradingSessions, tradingSessionsUntil } from "./flag";

describe("earnings flag", () => {
  it("counts weekdays and skips weekends", () => {
    expect(tradingSessionsUntil("2026-11-06", "2026-11-09")).toBe(1);
    expect(tradingSessionsUntil("2026-11-06", "2026-11-10")).toBe(2);
    expect(tradingSessionsUntil("2026-11-06", "2026-11-06")).toBe(0);
    expect(tradingSessionsUntil("2026-11-09", "2026-11-06")).toBeNull();
  });

  it("includes today and the configured number of upcoming sessions", () => {
    expect(isEarningsWithinTradingSessions("2026-11-05", "2026-11-05")).toBe(true);
    expect(isEarningsWithinTradingSessions("2026-11-06", "2026-11-05")).toBe(true);
    expect(isEarningsWithinTradingSessions("2026-11-16", "2026-11-05")).toBe(true);
    expect(isEarningsWithinTradingSessions("2026-11-17", "2026-11-05")).toBe(false);
    expect(isEarningsWithinTradingSessions("2026-11-04", "2026-11-05")).toBe(false);
  });
});
