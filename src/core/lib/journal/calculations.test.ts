import { describe, expect, it } from "vitest";
import type { CapitalEntry } from "./capital";
import { summarizeCapital } from "./performance";
import {
  isTradeInRange,
  markToMarket,
  orderLegs,
  summarizeTrade,
  totalsOf,
  type Trade,
  type TradeFill,
  type TradeSummary,
} from "./trade";

const DAY = 24 * 60 * 60 * 1000;
const START = Date.UTC(2024, 0, 1);

function fill(
  id: string,
  side: TradeFill["side"],
  quantity: number,
  price: number,
  at: number,
  fee = 0,
): TradeFill {
  return { id, side, quantity, price, at, fee, executionIds: [] };
}

function trade(
  id: string,
  direction: Trade["direction"],
  fills: TradeFill[],
  stopLoss: number | null = null,
): Trade {
  return {
    id,
    journalId: "journal-1",
    symbol: { exchange: "NSE", tradingSymbol: "TEST" },
    direction,
    source: "manual",
    accountId: null,
    fills,
    notes: "",
    tags: [],
    stopLoss,
    target: null,
    createdAt: fills[0]?.at ?? 0,
    updatedAt: fills[fills.length - 1]?.at ?? 0,
  };
}

function capital(
  id: string,
  eventType: CapitalEntry["eventType"],
  amount: number,
  at: number,
): CapitalEntry {
  return {
    id,
    journalId: "journal-1",
    accountId: "account-1",
    eventType,
    amount,
    at,
    notes: "",
    createdAt: at,
  };
}

const longClosed = summarizeTrade(
  trade(
    "long-closed",
    "long",
    [
      fill("l1", "buy", 100, 100, START + DAY, 10),
      fill("l2", "buy", 100, 120, START + 2 * DAY, 10),
      fill("l3", "sell", 150, 140, START + 3 * DAY, 15),
      fill("l4", "sell", 50, 160, START + 4 * DAY, 5),
    ],
    90,
  ),
);

const shortOpen = summarizeTrade(
  trade(
    "short-open",
    "short",
    [
      fill("s1", "sell", 50, 200, START + 5 * DAY, 5),
      fill("s2", "buy", 20, 180, START + 6 * DAY, 2),
    ],
    210,
  ),
  190,
);

const breakeven = summarizeTrade(
  trade("breakeven", "long", [
    fill("b1", "buy", 10, 100, START + 7 * DAY, 1),
    fill("b2", "sell", 10, 100.1, START + 8 * DAY, 0),
  ]),
);

const loss = summarizeTrade(
  trade("loss", "long", [
    fill("x1", "buy", 10, 100, START + 9 * DAY, 0),
    fill("x2", "sell", 10, 90, START + 10 * DAY, 0),
  ]),
);

function expectClose(actual: number | null, expected: number, digits = 2): void {
  expect(actual).not.toBeNull();
  expect(actual).toBeCloseTo(expected, digits);
}

describe("trade calculations", () => {
  it("covers every field of a closed long trade", () => {
    expect(longClosed).toMatchObject({
      entryQuantity: 200,
      exitQuantity: 200,
      openQuantity: 0,
      avgEntryPrice: 110,
      avgExitPrice: 145,
      openedAt: START + DAY,
      closedAt: START + 4 * DAY,
      durationMs: 3 * DAY,
      grossPnl: 7_000,
      fees: 40,
      netPnl: 6_960,
      returnPct: 31.6364,
      status: "win",
      unrealizedPnl: null,
      lastPrice: null,
    });
    expect(longClosed.rMultiple).toBe(1.74);
  });

  it("covers every field of a partially closed short trade", () => {
    expect(shortOpen).toMatchObject({
      entryQuantity: 50,
      exitQuantity: 20,
      openQuantity: 30,
      avgEntryPrice: 200,
      avgExitPrice: 180,
      openedAt: START + 5 * DAY,
      closedAt: null,
      durationMs: null,
      grossPnl: 400,
      fees: 4,
      netPnl: 396,
      returnPct: 9.9,
      status: "open",
      lastPrice: 190,
      unrealizedPnl: 300,
    });
    expect(shortOpen.rMultiple).toBe(1.98);
  });

  it("classifies breakeven and loss trades", () => {
    expect(breakeven.netPnl).toBe(0);
    expect(breakeven.status).toBe("breakeven");
    expect(loss.netPnl).toBe(-100);
    expect(loss.status).toBe("loss");
  });

  it("covers every total field", () => {
    const totals = totalsOf([longClosed, shortOpen, breakeven, loss]);

    expect(totals.netPnl).toBe(7_256);
    expect(totals.unrealizedPnl).toBe(300);
    expect(totals.count).toBe(4);
    expect(totals.winRate).toBe(33.33);
    expect(totals.avgWin).toBe(6_960);
    expect(totals.avgLoss).toBe(-100);
    expect(totals.totalR).toBe(3.72);
  });

  it("assigns a trade to the range it closed in, or opened in while open", () => {
    expect(isTradeInRange(longClosed, START + 3 * DAY, START + 5 * DAY)).toBe(true);
    expect(isTradeInRange(longClosed, START + 5 * DAY, START + 6 * DAY)).toBe(false);
    expect(isTradeInRange(longClosed, null, START + 3 * DAY)).toBe(false);
    expect(isTradeInRange(shortOpen, START + 4 * DAY, START + 7 * DAY)).toBe(true);
    expect(isTradeInRange(shortOpen, START + 6 * DAY, START + 7 * DAY)).toBe(false);
    expect(isTradeInRange(shortOpen, null, null)).toBe(true);
  });

  it("consolidates fills that share an order id", () => {
    const imported = summarizeTrade(
      trade("order-legs", "long", [
        fill("account|zerodha:AB|1001", "buy", 100, 100, START + 12 * DAY),
        fill("account|zerodha:AB|1001", "buy", 160, 100, START + 13 * DAY),
        fill("account|zerodha:AB|1002", "sell", 100, 110, START + 14 * DAY),
        fill("account|zerodha:AB|1002-open", "sell", 60, 110, START + 14 * DAY),
      ]),
    );
    imported.trade.source = "imported";

    const legs = orderLegs(imported);

    expect(legs).toHaveLength(2);
    expect(legs[0]).toMatchObject({
      orderId: "1001",
      side: "buy",
      quantity: 260,
      value: 26_000,
      fills: 2,
    });
    expect(legs[0]?.fillIds).toHaveLength(2);
    expect(legs[1]).toMatchObject({
      orderId: "1002",
      side: "sell",
      quantity: 160,
      value: 17_600,
      fills: 2,
    });
    expect(legs[1]?.fillIds).toContain("account|zerodha:AB|1002-open");
  });

  it("keeps each manual fill as its own unlabelled leg", () => {
    const legs = orderLegs(longClosed);

    expect(legs).toHaveLength(4);
    expect(legs.every((leg) => leg.orderId === null && leg.fills === 1)).toBe(true);
  });

  it("marks the open quantity in both directions", () => {
    const openLong = summarizeTrade(
      trade("mark-long", "long", [fill("m1", "buy", 50, 1_000, START + 11 * DAY)]),
    );

    expect(markToMarket(shortOpen, 190)).toBe(300);
    expect(markToMarket(openLong, 1_100)).toBe(5_000);
    expect(markToMarket(longClosed, 130)).toBeNull();
    expect(markToMarket(shortOpen, Number.NaN)).toBeNull();
  });
});

const entries: CapitalEntry[] = [
  capital("c1", "initial_balance", 1_000_000, START),
  capital("c2", "carried_forward_pnl", -50_000, START + 3_600_000),
  capital("c3", "deposit", 200_000, START + 30 * DAY),
  capital("c4", "withdrawal", 100_000, START + 60 * DAY),
  capital("c5", "charges", 10_000, START + 90 * DAY),
];

const tradeA = summarizeTrade(
  trade("trade-a", "long", [
    fill("a1", "buy", 200, 1_000, START + 10 * DAY, 1_000),
    fill("a2", "sell", 200, 1_500, START + 20 * DAY),
  ]),
);
const tradeB = summarizeTrade(
  trade("trade-b", "long", [
    fill("b1", "buy", 100, 1_000, START + 40 * DAY, 500),
    fill("b2", "sell", 100, 700, START + 50 * DAY),
  ]),
);
const tradeC = summarizeTrade(
  trade("trade-c", "long", [
    fill("c1", "buy", 100, 1_000, START + 70 * DAY),
    fill("c2", "sell", 100, 1_500, START + 80 * DAY),
  ]),
);
const tradeD = summarizeTrade(
  trade("trade-d", "long", [fill("d1", "buy", 50, 1_000, START + 100 * DAY)]),
);

const trades: TradeSummary[] = [tradeA, tradeB, tradeC, tradeD];

describe("capital calculations", () => {
  it("returns the zero summary before any funding", () => {
    const summary = summarizeCapital({ entries: [], trades: [] });

    expect(summary).toEqual({
      hasCapital: false,
      allTime: {
        startingCapital: 0,
        currentCapital: 0,
        nav: 100,
        returnPct: 0,
        totalDeposits: 0,
        totalWithdrawals: 0,
        netInflows: 0,
        grossPnl: 0,
        tradeFees: 0,
        capitalCharges: 0,
        totalCharges: 0,
        carriedForwardPnl: 0,
        netPnl: 0,
        peakNav: 100,
        maxDrawdownPct: 0,
        currentDrawdownPct: 0,
        xirrPct: null,
      },
      period: {
        startingCapital: 0,
        endingCapital: 0,
        startingNav: 100,
        endingNav: 100,
        returnPct: 0,
        grossReturnPct: 0,
        netInflows: 0,
        grossPnl: 0,
        carriedForwardPnl: 0,
        charges: 0,
        netPnl: 0,
        drawdownPct: 0,
        closedTrades: 0,
        winningTrades: 0,
        losingTrades: 0,
        winRate: 0,
        xirrPct: null,
      },
      tradeMetrics: {},
    });
  });

  it("covers every all-time field", () => {
    const summary = summarizeCapital({
      entries,
      trades,
      now: START + 120 * DAY,
    });

    expect(summary.hasCapital).toBe(true);
    expect(summary.allTime).toEqual({
      startingCapital: 1_000_000,
      currentCapital: 1_158_500,
      nav: 105.9982,
      returnPct: 5.9982,
      totalDeposits: 200_000,
      totalWithdrawals: 100_000,
      netInflows: 100_000,
      grossPnl: 70_000,
      tradeFees: 1_500,
      capitalCharges: 10_000,
      totalCharges: 11_500,
      carriedForwardPnl: -50_000,
      netPnl: 58_500,
      peakNav: 106.9132,
      maxDrawdownPct: 5,
      currentDrawdownPct: 0.8558,
      xirrPct: 17.0759,
    });
    expect(summary.period).toEqual({
      startingCapital: 1_000_000,
      endingCapital: 1_158_500,
      startingNav: 100,
      endingNav: 105.9982,
      returnPct: 5.9982,
      grossReturnPct: 7,
      netInflows: 100_000,
      grossPnl: 70_000,
      carriedForwardPnl: -50_000,
      charges: 11_500,
      netPnl: 58_500,
      drawdownPct: 5,
      closedTrades: 3,
      winningTrades: 2,
      losingTrades: 1,
      winRate: 66.67,
      xirrPct: 17.0759,
    });

    const a = summary.tradeMetrics["trade-a"];
    const b = summary.tradeMetrics["trade-b"];
    const c = summary.tradeMetrics["trade-c"];
    const d = summary.tradeMetrics["trade-d"];

    expect(a).toMatchObject({ capitalAtEntry: 950_000, peakPositionValue: 200_000 });
    expect(b).toMatchObject({ capitalAtEntry: 1_249_000, peakPositionValue: 100_000 });
    expect(c).toMatchObject({ capitalAtEntry: 1_118_500, peakPositionValue: 100_000 });
    expect(d).toMatchObject({ capitalAtEntry: 1_158_500, peakPositionValue: 50_000 });
    expectClose(a?.allocationPct ?? null, 21.0526, 4);
    expectClose(a?.rocPct ?? null, 10.4211, 4);
    expectClose(b?.allocationPct ?? null, 8.0064, 4);
    expectClose(b?.rocPct ?? null, -2.442, 4);
    expectClose(c?.allocationPct ?? null, 8.9405, 4);
    expectClose(c?.rocPct ?? null, 4.4703, 4);
    expectClose(d?.allocationPct ?? null, 4.3159, 4);
    expect(d?.rocPct).toBe(0);
  });

  it("resets NAV after a total loss and a later deposit", () => {
    const lossEntries = [
      capital("c1", "initial_balance", 100_000, START),
      capital("c2", "charges", 100_000, START + 10 * DAY),
      capital("c3", "deposit", 50_000, START + 20 * DAY),
    ];

    const wiped = summarizeCapital({
      entries: lossEntries.slice(0, 2),
      trades: [],
      now: START + 15 * DAY,
    });
    expect(wiped.allTime.currentCapital).toBe(0);
    expect(wiped.allTime.nav).toBe(0);
    expect(wiped.allTime.returnPct).toBe(-100);
    expect(wiped.allTime.maxDrawdownPct).toBe(100);

    const restarted = summarizeCapital({ entries: lossEntries, trades: [], now: START + 25 * DAY });
    expect(restarted.allTime.currentCapital).toBe(50_000);
    expect(restarted.allTime.nav).toBe(100);
    expect(restarted.allTime.returnPct).toBe(0);
  });

  it("keeps returns, P&L, drawdown, and trade metrics unchanged by a later deposit", () => {
    const baseEntries = [capital("c1", "initial_balance", 1_000_000, START)];
    const withDeposit = [...baseEntries, capital("c2", "deposit", 500_000, START + 60 * DAY)];
    const before = summarizeCapital({
      entries: baseEntries,
      trades: [tradeA, tradeB],
      now: START + 90 * DAY,
    });
    const after = summarizeCapital({
      entries: withDeposit,
      trades: [tradeA, tradeB],
      now: START + 90 * DAY,
    });

    expect(after.allTime.currentCapital).toBe(before.allTime.currentCapital + 500_000);
    expect(after.allTime.totalDeposits).toBe(500_000);
    expect(after.allTime.netInflows).toBe(500_000);

    for (const field of [
      "nav",
      "returnPct",
      "grossPnl",
      "tradeFees",
      "capitalCharges",
      "totalCharges",
      "netPnl",
      "peakNav",
      "maxDrawdownPct",
      "currentDrawdownPct",
    ] as const) {
      expect(after.allTime[field]).toBe(before.allTime[field]);
    }

    for (const field of [
      "returnPct",
      "grossReturnPct",
      "grossPnl",
      "charges",
      "netPnl",
      "drawdownPct",
      "closedTrades",
      "winningTrades",
      "losingTrades",
      "winRate",
    ] as const) {
      expect(after.period[field]).toBe(before.period[field]);
    }

    expect(after.tradeMetrics["trade-a"]).toEqual(before.tradeMetrics["trade-a"]);
    expect(after.tradeMetrics["trade-b"]).toEqual(before.tradeMetrics["trade-b"]);
  });

  it("caps a custom period at until without changing all-time totals", () => {
    const summary = summarizeCapital({
      entries,
      trades,
      since: START + 35 * DAY,
      until: START + 75 * DAY,
      now: START + 120 * DAY,
    });

    expect(summary.period).toMatchObject({
      startingCapital: 1_249_000,
      endingCapital: 1_118_500,
      startingNav: 104.9,
      netInflows: -100_000,
      grossPnl: -30_000,
      charges: 500,
      netPnl: -30_500,
      closedTrades: 1,
      winningTrades: 0,
      losingTrades: 1,
      winRate: 0,
    });
    expect(summary.period.endingNav).toBeCloseTo(102.3384, 4);
    expect(summary.period.returnPct).toBeCloseTo(-2.442, 3);
    expect(summary.period.grossReturnPct).toBeCloseTo(-2.4019, 4);
    expect(summary.period.drawdownPct).toBeCloseTo(2.442, 3);
    expect(summary.period.xirrPct).not.toBeNull();

    expect(summary.allTime.currentCapital).toBe(1_158_500);
    expect(summary.allTime.grossPnl).toBe(70_000);
    expect(summary.allTime.netPnl).toBe(58_500);
    expect(summary.allTime.nav).toBeCloseTo(105.9982, 4);
  });

  it("solves a negative XIRR", () => {
    const entries = [capital("c1", "initial_balance", 1_000_000, START)];
    const losing = trade("losing", "long", [
      fill("l1", "buy", 100, 10_000, START + 10 * DAY),
      fill("l2", "sell", 100, 9_000, START + 100 * DAY),
    ]);
    const summary = summarizeCapital({
      entries,
      trades: [summarizeTrade(losing)],
      now: START + 365 * DAY,
    });

    expect(summary.allTime.xirrPct).toBeCloseTo(-10, 1);
  });

  it("covers every period field", () => {
    const summary = summarizeCapital({
      entries,
      trades,
      since: START + 35 * DAY,
      now: START + 120 * DAY,
    });

    expect(summary.period).toEqual({
      startingCapital: 1_249_000,
      endingCapital: 1_158_500,
      startingNav: 104.9,
      endingNav: 105.9982,
      returnPct: 1.0469,
      grossReturnPct: 1.6013,
      netInflows: -100_000,
      grossPnl: 20_000,
      carriedForwardPnl: 0,
      charges: 10_500,
      netPnl: 9_500,
      drawdownPct: 2.442,
      closedTrades: 2,
      winningTrades: 1,
      losingTrades: 1,
      winRate: 50,
      xirrPct: 3.5078,
    });
  });
});
