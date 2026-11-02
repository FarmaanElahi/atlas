import { describe, expect, it } from "vitest";
import { sortWatchlistSymbols } from "./sort";
import type { WatchlistSortValues } from "./types";

describe("sortWatchlistSymbols", () => {
  it("sorts each section group without moving section entries", () => {
    const symbols = ["Z", "###S1", "B", "A", "###S2", "D", "C"];
    const values: WatchlistSortValues = {
      Z: "Z",
      B: "B",
      A: "A",
      D: "D",
      C: "C",
    };

    expect(sortWatchlistSymbols(symbols, { key: "symbol", direction: "asc" }, values)).toEqual([
      "Z",
      "###S1",
      "A",
      "B",
      "###S2",
      "C",
      "D",
    ]);
    expect(symbols).toEqual(["Z", "###S1", "B", "A", "###S2", "D", "C"]);
  });

  it("keeps missing numeric values at the end in both directions", () => {
    const symbols = ["A", "B", "C", "D"];
    const values: WatchlistSortValues = { A: 2, B: null, C: 1, D: 3 };

    expect(sortWatchlistSymbols(symbols, { key: "last", direction: "asc" }, values)).toEqual([
      "C",
      "A",
      "D",
      "B",
    ]);
    expect(sortWatchlistSymbols(symbols, { key: "last", direction: "desc" }, values)).toEqual([
      "D",
      "A",
      "C",
      "B",
    ]);
  });

  it("keeps ties in original order and places new symbols at the end", () => {
    const symbols = ["A", "C", "B", "NEW"];
    const values: WatchlistSortValues = { A: 1, C: 1, B: 1, NEW: null };

    expect(sortWatchlistSymbols(symbols, { key: "change", direction: "asc" }, values)).toEqual([
      "A",
      "C",
      "B",
      "NEW",
    ]);
  });

  it("returns the original order when no sort is active", () => {
    const symbols = ["B", "###S", "A"];
    expect(sortWatchlistSymbols(symbols, null, {})).toBe(symbols);
  });
});
