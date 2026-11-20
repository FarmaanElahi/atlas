import { describe, expect, it } from "vitest";
import { markersForTrade, rangeForTrade } from "./chart-markers";
import type { Trade, TradeFill } from "./trade";

let sequence = 0;

function fill(
  partial: Partial<TradeFill> & { side: TradeFill["side"]; quantity: number; price: number },
): TradeFill {
  sequence += 1;
  return {
    id: `fill-${sequence}`,
    at: 1_000 * sequence,
    fee: 0,
    executionIds: [],
    ...partial,
  };
}

function trade(partial: Partial<Trade> & { fills: TradeFill[] }): Trade {
  return {
    id: "trade-1",
    journalId: "journal-1",
    symbol: { exchange: "NSE", tradingSymbol: "RELIANCE" },
    direction: "long",
    source: "imported",
    accountId: "zerodha:A",
    notes: "",
    tags: [],
    stopLoss: null,
    target: null,
    createdAt: 0,
    updatedAt: 0,
    ...partial,
  };
}

describe("markersForTrade", () => {
  it("marks a long entry up and its exit down", () => {
    const fills = [
      fill({ side: "buy", quantity: 10, price: 100, at: 60_000 }),
      fill({ side: "sell", quantity: 10, price: 110, at: 120_000 }),
    ];

    const markers = markersForTrade(trade({ fills }));
    expect(markers.map((marker) => marker.side)).toEqual(["buy", "sell"]);
    expect(markers.map((marker) => marker.role)).toEqual(["entry", "exit"]);
    expect(markers.map((marker) => marker.text)).toEqual(["Buy 10 at 100", "Sell 10 at 110"]);
    expect(markers[0]?.time).toBe(60);
  });

  it("reverses the arrows for a short without a special case", () => {
    const fills = [
      fill({ side: "sell", quantity: 10, price: 110, at: 60_000 }),
      fill({ side: "buy", quantity: 10, price: 100, at: 120_000 }),
    ];

    const markers = markersForTrade(trade({ direction: "short", fills }));
    expect(markers.map((marker) => marker.side)).toEqual(["sell", "buy"]);
    expect(markers.map((marker) => marker.role)).toEqual(["entry", "exit"]);
    expect(markers.map((marker) => marker.text)).toEqual(["Sell 10 at 110", "Buy 10 at 100"]);
  });

  it("marks every fill when a trade scales in and out", () => {
    const fills = [
      fill({ side: "buy", quantity: 5, price: 100, at: 60_000 }),
      fill({ side: "buy", quantity: 5, price: 102, at: 90_000 }),
      fill({ side: "sell", quantity: 4, price: 110, at: 120_000 }),
      fill({ side: "sell", quantity: 6, price: 112, at: 150_000 }),
    ];

    const markers = markersForTrade(trade({ fills }));
    expect(markers).toHaveLength(4);
    expect(markers.filter((marker) => marker.role === "entry")).toHaveLength(2);
    expect(markers.filter((marker) => marker.role === "exit")).toHaveLength(2);
  });
});

describe("rangeForTrade", () => {
  it("pads the window by a tenth of its span", () => {
    const fills = [
      fill({ side: "buy", quantity: 1, price: 100, at: 0 }),
      fill({ side: "sell", quantity: 1, price: 100, at: 7_200_000 }),
    ];

    const range = rangeForTrade(trade({ fills }));
    expect(range).toEqual({ from: -720, to: 7_920 });
  });

  it("holds a five minute floor for a single fill", () => {
    const fills = [fill({ side: "buy", quantity: 1, price: 100, at: 600_000 })];

    const range = rangeForTrade(trade({ fills }));
    expect(range).toEqual({ from: 300, to: 900 });
  });

  it("caps the padding at a day for a long merge", () => {
    const day = 24 * 60 * 60 * 1000;
    const fills = [
      fill({ side: "buy", quantity: 1, price: 100, at: 0 }),
      fill({ side: "sell", quantity: 1, price: 100, at: 100 * day }),
    ];

    const range = rangeForTrade(trade({ fills }));
    expect(range).toEqual({ from: -86_400, to: 8_726_400 });
  });

  it("returns null with no fills", () => {
    expect(rangeForTrade(trade({ fills: [] }))).toBeNull();
  });
});
