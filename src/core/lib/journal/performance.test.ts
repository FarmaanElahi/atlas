import { describe, expect, it } from "vitest";
import type { CapitalEntry, CapitalEventType } from "./capital";
import { summarizeCapital } from "./performance";
import type { TradeFill, TradeSummary } from "./trade";

const DAY = 24 * 60 * 60 * 1000;
const START = Date.UTC(2024, 0, 1);

function capital(
  eventType: CapitalEventType,
  amount: number,
  at: number,
  id = `${eventType}-${at}`,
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

function fill(
  id: string,
  side: "buy" | "sell",
  quantity: number,
  price: number,
  at: number,
): TradeFill {
  return { id, side, quantity, price, at, fee: 0, executionIds: [] };
}

function trade(overrides: {
  id?: string;
  openedAt: number;
  closedAt: number | null;
  entries: TradeFill[];
  exits?: TradeFill[];
  netPnl: number;
  grossPnl?: number;
  fees?: number;
  status?: TradeSummary["status"];
}): TradeSummary {
  const exits = overrides.exits ?? [];
  const entryQuantity = overrides.entries.reduce((total, item) => total + item.quantity, 0);
  const exitQuantity = exits.reduce((total, item) => total + item.quantity, 0);
  const entryValue = overrides.entries.reduce(
    (total, item) => total + item.quantity * item.price,
    0,
  );
  const exitValue = exits.reduce((total, item) => total + item.quantity * item.price, 0);
  const avgEntryPrice = entryQuantity > 0 ? entryValue / entryQuantity : 0;
  const avgExitPrice = exitQuantity > 0 ? exitValue / exitQuantity : null;

  return {
    trade: {
      id: overrides.id ?? `trade-${overrides.openedAt}`,
      journalId: "journal-1",
      symbol: { exchange: "NSE", tradingSymbol: "TEST" },
      direction: "long",
      source: "manual",
      accountId: null,
      fills: [...overrides.entries, ...exits],
      notes: "",
      tags: [],
      stopLoss: null,
      target: null,
      createdAt: overrides.openedAt,
      updatedAt: overrides.closedAt ?? overrides.openedAt,
    },
    entryQuantity,
    exitQuantity,
    openQuantity: Math.max(0, entryQuantity - exitQuantity),
    avgEntryPrice,
    avgExitPrice,
    openedAt: overrides.openedAt,
    closedAt: overrides.closedAt,
    durationMs: overrides.closedAt === null ? null : overrides.closedAt - overrides.openedAt,
    grossPnl: overrides.grossPnl ?? overrides.netPnl,
    fees: overrides.fees ?? 0,
    netPnl: overrides.netPnl,
    unrealizedPnl: null,
    lastPrice: null,
    returnPct: entryValue > 0 ? (overrides.netPnl / entryValue) * 100 : 0,
    rMultiple: null,
    status: overrides.status ?? (overrides.closedAt === null ? "open" : "win"),
  };
}

describe("summarizeCapital", () => {
  it("reports no capital until an entry exists", () => {
    const summary = summarizeCapital({ entries: [], trades: [] });

    expect(summary.hasCapital).toBe(false);
    expect(summary.allTime.currentCapital).toBe(0);
    expect(summary.allTime.returnPct).toBe(0);
  });

  it("keeps the return unchanged when a deposit arrives at a higher NAV", () => {
    const entries = [
      capital("initial_balance", 1_000_000, START),
      capital("deposit", 550_000, START + 60 * DAY),
    ];
    const closed = trade({
      openedAt: START + 14 * DAY,
      closedAt: START + 31 * DAY,
      entries: [fill("b1", "buy", 100, 2_000, START + 14 * DAY)],
      exits: [fill("s1", "sell", 100, 3_000, START + 31 * DAY)],
      netPnl: 100_000,
    });

    const summary = summarizeCapital({ entries, trades: [closed], now: START + 120 * DAY });

    expect(summary.allTime.currentCapital).toBe(1_650_000);
    expect(summary.allTime.totalDeposits).toBe(550_000);
    expect(summary.allTime.returnPct).toBeCloseTo(10, 6);
    expect(summary.allTime.nav).toBeCloseTo(110, 6);
  });

  it("redeems units on a withdrawal without changing the return", () => {
    const entries = [
      capital("initial_balance", 1_000_000, START),
      capital("withdrawal", 600_000, START + 60 * DAY),
    ];
    const closed = trade({
      openedAt: START + 10 * DAY,
      closedAt: START + 31 * DAY,
      entries: [fill("b1", "buy", 100, 2_000, START + 10 * DAY)],
      exits: [fill("s1", "sell", 100, 4_000, START + 31 * DAY)],
      netPnl: 200_000,
    });

    const summary = summarizeCapital({ entries, trades: [closed], now: START + 90 * DAY });

    expect(summary.allTime.currentCapital).toBe(600_000);
    expect(summary.allTime.totalWithdrawals).toBe(600_000);
    expect(summary.allTime.nav).toBeCloseTo(120, 6);
    expect(summary.allTime.returnPct).toBeCloseTo(20, 6);
  });

  it("caps a withdrawal at the available equity", () => {
    const entries = [
      capital("initial_balance", 100_000, START),
      capital("withdrawal", 150_000, START + 10 * DAY),
    ];

    const summary = summarizeCapital({ entries, trades: [], now: START + 40 * DAY });

    expect(summary.allTime.currentCapital).toBe(0);
    expect(summary.allTime.totalWithdrawals).toBe(100_000);
    expect(summary.allTime.returnPct).toBe(0);
  });

  it("lowers NAV on charges and keeps carried-forward P&L signed", () => {
    const entries = [
      capital("initial_balance", 500_000, START),
      capital("charges", 10_000, START + 30 * DAY),
      capital("carried_forward_pnl", -150_000, START + 31 * DAY),
    ];
    const closed = trade({
      openedAt: START + 40 * DAY,
      closedAt: START + 60 * DAY,
      entries: [fill("b1", "buy", 50, 3_000, START + 40 * DAY)],
      exits: [fill("s1", "sell", 50, 4_000, START + 60 * DAY)],
      netPnl: 50_000,
    });

    const summary = summarizeCapital({ entries, trades: [closed], now: START + 90 * DAY });

    expect(summary.allTime.currentCapital).toBe(390_000);
    expect(summary.allTime.carriedForwardPnl).toBe(-150_000);
    expect(summary.allTime.totalCharges).toBe(10_000);
    expect(summary.allTime.netPnl).toBe(-110_000);
    expect(summary.allTime.returnPct).toBeCloseTo(-22, 6);
  });

  it("measures a period from the NAV at its start, not from the first deposit", () => {
    const entries = [capital("initial_balance", 1_000_000, START)];
    const loss = trade({
      id: "loss",
      openedAt: START + 100 * DAY,
      closedAt: START + 120 * DAY,
      entries: [fill("b1", "buy", 100, 1_500, START + 100 * DAY)],
      exits: [fill("s1", "sell", 100, 500, START + 120 * DAY)],
      netPnl: -200_000,
      status: "loss",
    });
    const win = trade({
      id: "win",
      openedAt: Date.UTC(2026, 1, 1),
      closedAt: Date.UTC(2026, 1, 15),
      entries: [fill("b2", "buy", 100, 2_500, Date.UTC(2026, 1, 1))],
      exits: [fill("s2", "sell", 100, 4_100, Date.UTC(2026, 1, 15))],
      netPnl: 160_000,
    });

    const summary = summarizeCapital({
      entries,
      trades: [loss, win],
      since: Date.UTC(2026, 0, 1),
      now: Date.UTC(2026, 5, 1),
    });

    expect(summary.allTime.currentCapital).toBe(960_000);
    expect(summary.allTime.returnPct).toBeCloseTo(-4, 6);
    expect(summary.period.startingCapital).toBe(800_000);
    expect(summary.period.endingCapital).toBe(960_000);
    expect(summary.period.returnPct).toBeCloseTo(20, 6);
    expect(summary.period.grossPnl).toBe(160_000);
    expect(summary.period.closedTrades).toBe(1);
  });

  it("uses NAV for peak-to-trough drawdown", () => {
    const entries = [capital("initial_balance", 1_000_000, START)];
    const win = trade({
      id: "win",
      openedAt: START + 5 * DAY,
      closedAt: START + 10 * DAY,
      entries: [fill("b1", "buy", 100, 1_000, START + 5 * DAY)],
      exits: [fill("s1", "sell", 100, 3_000, START + 10 * DAY)],
      netPnl: 200_000,
    });
    const loss = trade({
      id: "loss",
      openedAt: START + 15 * DAY,
      closedAt: START + 20 * DAY,
      entries: [fill("b2", "buy", 100, 3_000, START + 15 * DAY)],
      exits: [fill("s2", "sell", 100, 0, START + 20 * DAY)],
      netPnl: -300_000,
      status: "loss",
    });

    const summary = summarizeCapital({
      entries,
      trades: [win, loss],
      now: START + 30 * DAY,
    });

    expect(summary.allTime.nav).toBeCloseTo(90, 6);
    expect(summary.allTime.peakNav).toBeCloseTo(120, 6);
    expect(summary.allTime.maxDrawdownPct).toBeCloseTo(25, 6);
    expect(summary.allTime.currentDrawdownPct).toBeCloseTo(25, 6);
  });

  it("attributes peak position and ROC to capital at entry", () => {
    const entries = [capital("initial_balance", 1_000_000, START)];
    const closed = trade({
      id: "scaled",
      openedAt: START + 10 * DAY,
      closedAt: START + 20 * DAY,
      entries: [
        fill("b1", "buy", 1_000, 100, START + 10 * DAY),
        fill("b2", "buy", 1_000, 100, START + 12 * DAY),
      ],
      exits: [
        fill("s1", "sell", 1_000, 110, START + 14 * DAY),
        fill("s2", "sell", 1_000, 120, START + 20 * DAY),
      ],
      netPnl: 30_000,
    });

    const summary = summarizeCapital({ entries, trades: [closed], now: START + 30 * DAY });
    const metrics = summary.tradeMetrics.scaled;

    expect(metrics?.capitalAtEntry).toBe(1_000_000);
    expect(metrics?.peakPositionValue).toBe(200_000);
    expect(metrics?.allocationPct).toBeCloseTo(20, 6);
    expect(metrics?.rocPct).toBeCloseTo(3, 6);
  });

  it("ignores trades that closed before the first funding entry", () => {
    const entries = [capital("initial_balance", 1_000_000, START)];
    const old = trade({
      id: "old",
      openedAt: START - 30 * DAY,
      closedAt: START - 10 * DAY,
      entries: [fill("b1", "buy", 100, 1_000, START - 30 * DAY)],
      exits: [fill("s1", "sell", 100, 2_000, START - 10 * DAY)],
      netPnl: 100_000,
    });

    const summary = summarizeCapital({ entries, trades: [old], now: START + DAY });

    expect(summary.allTime.currentCapital).toBe(1_000_000);
    expect(summary.allTime.grossPnl).toBe(0);
    expect(summary.allTime.returnPct).toBe(0);
    expect(summary.tradeMetrics.old).toBeUndefined();
  });

  it("computes annual XIRR from external flows and closing equity", () => {
    const entries = [capital("initial_balance", 1_000_000, START)];
    const closed = trade({
      openedAt: START + 10 * DAY,
      closedAt: START + 100 * DAY,
      entries: [fill("b1", "buy", 100, 10_000, START + 10 * DAY)],
      exits: [fill("s1", "sell", 100, 11_000, START + 100 * DAY)],
      netPnl: 100_000,
    });

    const summary = summarizeCapital({
      entries,
      trades: [closed],
      now: START + 365 * DAY,
    });

    expect(summary.allTime.xirrPct).toBeCloseTo(10, 1);
  });

  it("keeps XIRR at zero for a deposit that adds no return", () => {
    const entries = [
      capital("initial_balance", 1_000_000, START),
      capital("deposit", 1_000_000, START + 182 * DAY),
    ];

    const summary = summarizeCapital({ entries, trades: [], now: START + 365 * DAY });

    expect(summary.allTime.currentCapital).toBe(2_000_000);
    expect(summary.allTime.xirrPct).toBeCloseTo(0, 4);
  });

  it("starts period XIRR from the equity already invested at the boundary", () => {
    const entries = [capital("initial_balance", 1_000_000, START)];
    const closed = trade({
      openedAt: START + 10 * DAY,
      closedAt: START + 100 * DAY,
      entries: [fill("b1", "buy", 100, 10_000, START + 10 * DAY)],
      exits: [fill("s1", "sell", 100, 11_000, START + 100 * DAY)],
      netPnl: 100_000,
    });

    const summary = summarizeCapital({
      entries,
      trades: [closed],
      since: START + 200 * DAY,
      now: START + 365 * DAY,
    });

    expect(summary.allTime.xirrPct).toBeCloseTo(10, 1);
    expect(summary.period.xirrPct).toBeCloseTo(0, 4);
  });

  it("returns null XIRR when the flows cannot solve", () => {
    const entries = [
      capital("initial_balance", 1_000_000, START),
      capital("withdrawal", 1_000_000, START, "withdrawal-same-day"),
    ];

    const summary = summarizeCapital({ entries, trades: [], now: START + DAY });

    expect(summary.allTime.xirrPct).toBeNull();
  });

  it("returns null XIRR before the ledger spans a month", () => {
    const entries = [capital("initial_balance", 1_000_000, START)];
    const closed = trade({
      openedAt: START + DAY,
      closedAt: START + 10 * DAY,
      entries: [fill("b1", "buy", 100, 1_000, START + DAY)],
      exits: [fill("s1", "sell", 100, 1_100, START + 10 * DAY)],
      netPnl: 10_000,
    });

    const summary = summarizeCapital({ entries, trades: [closed], now: START + 20 * DAY });

    expect(summary.allTime.returnPct).toBeCloseTo(1, 6);
    expect(summary.allTime.xirrPct).toBeNull();
  });
});
