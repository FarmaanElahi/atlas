import { describe, expect, it } from "vitest";
import {
  formatDuration,
  formatPrice,
  formatSignedMoney,
  formatSignedPercent,
  formatTimestamp,
  toneOf,
} from "./format";

describe("formatDuration", () => {
  it("formats minutes, hours, and days", () => {
    expect(formatDuration(30_000)).toBe("<1m");
    expect(formatDuration(5 * 60_000)).toBe("5m");
    expect(formatDuration((2 * 60 + 25) * 60_000)).toBe("2h 25m");
    expect(formatDuration((3 * 1440 + 4 * 60) * 60_000)).toBe("3d 4h");
  });

  it("renders a dash for unknown or negative durations", () => {
    expect(formatDuration(null)).toBe("—");
    expect(formatDuration(-1)).toBe("—");
  });
});

describe("formatPrice", () => {
  it("renders a dash for a missing exit price", () => {
    expect(formatPrice(null)).toBe("—");
  });

  it("groups thousands", () => {
    expect(formatPrice(12450.5)).toBe("12,450.5");
  });
});

describe("formatSignedPercent", () => {
  it("keeps the sign explicit", () => {
    expect(formatSignedPercent(10)).toBe("+10.00%");
    expect(formatSignedPercent(-2.5)).toBe("-2.50%");
    expect(formatSignedPercent(0)).toBe("0.00%");
  });
});

describe("formatSignedMoney", () => {
  it("prefixes a profit with a plus", () => {
    expect(formatSignedMoney(100).startsWith("+")).toBe(true);
  });

  it("keeps the minus from the currency format", () => {
    expect(formatSignedMoney(-100).startsWith("-")).toBe(true);
  });
});

describe("toneOf", () => {
  it("maps sign to a presentation tone", () => {
    expect(toneOf(10)).toBe("up");
    expect(toneOf(-10)).toBe("down");
    expect(toneOf(0)).toBe("flat");
    expect(toneOf(null)).toBe("flat");
  });
});

describe("formatTimestamp", () => {
  it("renders in IST regardless of the local zone", () => {
    // 2026-11-03T10:15:30+05:30
    const value = Date.parse("2026-11-03T10:15:30+05:30");
    expect(formatTimestamp(value)).toContain("10:15");
  });
});
