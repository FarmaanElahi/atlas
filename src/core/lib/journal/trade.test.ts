import { describe, expect, it } from "vitest";
import {
  entryFills,
  exitFills,
  stopSideWarning,
  summarizeTrade,
  validateTrade,
  type Trade,
  type TradeFill,
  type TradeInput,
} from "./trade";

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
    source: "manual",
    accountId: null,
    notes: "",
    tags: [],
    stopLoss: null,
    target: null,
    createdAt: 0,
    updatedAt: 0,
    ...partial,
  };
}

describe("summarizeTrade", () => {
  it("derives a closed long", () => {
    const summary = summarizeTrade(
      trade({
        fills: [
          fill({ side: "buy", quantity: 10, price: 100 }),
          fill({ side: "sell", quantity: 10, price: 110 }),
        ],
      }),
    );

    expect(summary).toMatchObject({
      entryQuantity: 10,
      exitQuantity: 10,
      openQuantity: 0,
      avgEntryPrice: 100,
      avgExitPrice: 110,
      grossPnl: 100,
      netPnl: 100,
      returnPct: 10,
      status: "win",
    });
    expect(summary.durationMs).toBeGreaterThan(0);
  });

  it("derives a short, where the entry is a sell", () => {
    const summary = summarizeTrade(
      trade({
        direction: "short",
        fills: [
          fill({ side: "sell", quantity: 10, price: 100 }),
          fill({ side: "buy", quantity: 10, price: 90 }),
        ],
      }),
    );

    expect(summary.grossPnl).toBe(100);
    expect(summary.status).toBe("win");
  });

  it("averages multiple fills on each side", () => {
    const summary = summarizeTrade(
      trade({
        fills: [
          fill({ side: "buy", quantity: 10, price: 100 }),
          fill({ side: "buy", quantity: 10, price: 120 }),
          fill({ side: "sell", quantity: 5, price: 130 }),
          fill({ side: "sell", quantity: 5, price: 140 }),
        ],
      }),
    );

    expect(summary.avgEntryPrice).toBe(110);
    expect(summary.avgExitPrice).toBe(135);
    expect(summary.exitQuantity).toBe(10);
    expect(summary.openQuantity).toBe(10);
    expect(summary.status).toBe("open");
  });

  it("stays open after a partial exit and realises only the closed part", () => {
    const summary = summarizeTrade(
      trade({
        fills: [
          fill({ side: "buy", quantity: 10, price: 100 }),
          fill({ side: "sell", quantity: 4, price: 110 }),
        ],
      }),
    );

    expect(summary).toMatchObject({
      status: "open",
      openQuantity: 6,
      grossPnl: 40,
      closedAt: null,
      durationMs: null,
    });
  });

  it("subtracts fees from net P&L", () => {
    const summary = summarizeTrade(
      trade({
        fills: [
          fill({ side: "buy", quantity: 10, price: 100, fee: 12 }),
          fill({ side: "sell", quantity: 10, price: 110, fee: 8 }),
        ],
      }),
    );

    expect(summary.grossPnl).toBe(100);
    expect(summary.fees).toBe(20);
    expect(summary.netPnl).toBe(80);
  });

  it("computes R from the stop", () => {
    const summary = summarizeTrade(
      trade({
        stopLoss: 95,
        fills: [
          fill({ side: "buy", quantity: 10, price: 100 }),
          fill({ side: "sell", quantity: 10, price: 110 }),
        ],
      }),
    );

    // 100 profit over 5 of risk per unit × 10 units.
    expect(summary.rMultiple).toBe(2);
  });

  it("leaves R null without a stop", () => {
    const summary = summarizeTrade(
      trade({ fills: [fill({ side: "buy", quantity: 1, price: 100 })] }),
    );
    expect(summary.rMultiple).toBeNull();
  });
});

describe("entry and exit roles", () => {
  it("treats buys as entries for a long", () => {
    const source = trade({
      fills: [
        fill({ side: "buy", quantity: 1, price: 100 }),
        fill({ side: "sell", quantity: 1, price: 110 }),
      ],
    });

    expect(entryFills(source)).toHaveLength(1);
    expect(entryFills(source)[0]?.side).toBe("buy");
    expect(exitFills(source)[0]?.side).toBe("sell");
  });

  it("treats sells as entries for a short", () => {
    const source = trade({
      direction: "short",
      fills: [
        fill({ side: "sell", quantity: 1, price: 100 }),
        fill({ side: "buy", quantity: 1, price: 110 }),
      ],
    });

    expect(entryFills(source)[0]?.side).toBe("sell");
    expect(exitFills(source)[0]?.side).toBe("buy");
  });
});

describe("validateTrade", () => {
  const base: TradeInput = {
    symbol: { exchange: "NSE", tradingSymbol: "RELIANCE" },
    direction: "long",
    fills: [],
    notes: "",
    tags: [],
    stopLoss: null,
    target: null,
  };

  it("rejects a trade with no fills", () => {
    expect(validateTrade(base)).toContain("at least one fill");
  });

  it("rejects exits larger than entries", () => {
    const input: TradeInput = {
      ...base,
      fills: [
        fill({ side: "buy", quantity: 5, price: 100 }),
        fill({ side: "sell", quantity: 6, price: 110 }),
      ],
    };
    expect(validateTrade(input)).toContain("Exits cannot exceed entries");
  });

  it("accepts a valid trade", () => {
    const input: TradeInput = {
      ...base,
      fills: [fill({ side: "buy", quantity: 5, price: 100 })],
    };
    expect(validateTrade(input)).toBeNull();
  });
});

describe("stopSideWarning", () => {
  const base: TradeInput = {
    symbol: { exchange: "NSE", tradingSymbol: "RELIANCE" },
    direction: "long",
    fills: [fill({ side: "buy", quantity: 10, price: 100 })],
    notes: "",
    tags: [],
    stopLoss: null,
    target: null,
  };

  it("warns when a long stop is above entry", () => {
    expect(stopSideWarning({ ...base, stopLoss: 105 })).toContain("at or above");
  });

  it("stays quiet when the stop is below entry", () => {
    expect(stopSideWarning({ ...base, stopLoss: 95 })).toBeNull();
  });
});
