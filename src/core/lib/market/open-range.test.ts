import { describe, expect, it } from "vitest";
import { openRangeLabel, parsePrice } from "./open-range";

describe("open range label", () => {
  it("marks open equal to high", () => {
    expect(openRangeLabel(100, 100, 99)).toBe("O=H");
  });

  it("marks open equal to low", () => {
    expect(openRangeLabel(100, 101, 100)).toBe("O=L");
  });

  it("marks both boundaries", () => {
    expect(openRangeLabel(100, 100, 100)).toBe("O=H=L");
  });

  it("returns nothing inside the range", () => {
    expect(openRangeLabel(100, 101, 99)).toBeNull();
  });

  it("ignores missing and zero values", () => {
    expect(openRangeLabel(undefined, 100, 100)).toBeNull();
    expect(openRangeLabel(0, 0, 0)).toBeNull();
    expect(openRangeLabel(100, undefined, 100)).toBe("O=L");
  });

  it("compares at paisa precision", () => {
    expect(openRangeLabel(100.004, 100.001, 99)).toBe("O=H");
  });

  it("parses ChartInk cells", () => {
    expect(parsePrice("123.45")).toBe(123.45);
    expect(parsePrice("")).toBeUndefined();
    expect(parsePrice("—")).toBeUndefined();
    expect(parsePrice(0)).toBeUndefined();
  });
});
