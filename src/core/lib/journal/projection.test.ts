import { describe, expect, it } from "vitest";
import { projectTrades } from "./projection";
import type { Journal } from "./types";
import type { Execution } from "./types";

const journal: Journal = { id: "j1", name: "Default", createdAt: 0, policy: "fifo" };
let seq = 0;

function fill(partial: {
  side: Execution["side"];
  quantity: number;
  price: number;
  at: number;
  orderId: string;
}): Execution {
  seq += 1;
  return {
    id: `acc|${seq}`,
    accountId: "zerodha:A",
    broker: "zerodha",
    brokerTradeId: `t${seq}`,
    orderId: partial.orderId,
    symbol: { exchange: "NSE", tradingSymbol: "RELIANCE" },
    side: partial.side,
    quantity: partial.quantity,
    price: partial.price,
    fee: 0,
    product: "unknown",
    executedAt: partial.at,
    importId: "i1",
  };
}

describe("projectTrades", () => {
  it("aggregates split fills of one order into one fill", () => {
    const executions = [
      fill({ side: "buy", quantity: 100, price: 100, at: 1_000, orderId: "e" }),
      fill({ side: "buy", quantity: 50, price: 100, at: 1_001, orderId: "e" }),
      fill({ side: "sell", quantity: 150, price: 110, at: 2_000, orderId: "x" }),
    ];

    const trades = projectTrades({ journal, executions, manualTrades: [], overrides: [] });
    expect(trades).toHaveLength(1);
    expect(trades[0]?.fills).toHaveLength(2);
    expect(trades[0]?.fills[0]?.quantity).toBe(150);
  });

  it("never matches across accounts", () => {
    const a = fill({ side: "buy", quantity: 10, price: 100, at: 1_000, orderId: "e" });
    const b = {
      ...fill({ side: "sell", quantity: 10, price: 110, at: 2_000, orderId: "x" }),
      accountId: "zerodha:B",
    };

    const trades = projectTrades({ journal, executions: [a, b], manualTrades: [], overrides: [] });
    expect(trades).toHaveLength(2);
  });

  it("keeps manual trades alongside derived ones", () => {
    const manual = {
      id: "m1",
      journalId: "j1",
      accountId: null,
      source: "manual" as const,
      symbol: { exchange: "NSE", tradingSymbol: "INFY" },
      direction: "long" as const,
      fills: [
        { id: "f", side: "buy" as const, quantity: 1, price: 100, at: 1, fee: 0, executionIds: [] },
        {
          id: "g",
          side: "sell" as const,
          quantity: 1,
          price: 110,
          at: 2,
          fee: 0,
          executionIds: [],
        },
      ],
      notes: "",
      tags: [],
      stopLoss: null,
      target: null,
      createdAt: 1,
      updatedAt: 2,
    };

    const trades = projectTrades({
      journal,
      executions: [],
      manualTrades: [manual],
      overrides: [],
    });
    expect(trades).toHaveLength(1);
    expect(trades[0]?.source).toBe("manual");
  });
});

describe("projectTrades overrides", () => {
  it("replaces a derived trade with the groups an override claims", () => {
    const executions = [
      fill({ side: "buy", quantity: 10, price: 100, at: 1_000, orderId: "e" }),
      fill({ side: "sell", quantity: 10, price: 110, at: 2_000, orderId: "x" }),
    ];
    const ids = executions.map((execution) => execution.id);

    const overrides = [
      {
        id: "o1",
        journalId: "j1",
        executionIds: ids,
        groups: [[ids[0] as string], [ids[1] as string]],
      },
    ];

    const trades = projectTrades({ journal, executions, manualTrades: [], overrides });
    expect(trades).toHaveLength(2);
    expect(trades.every((trade) => trade.source === "imported")).toBe(true);
  });

  it("keeps a merge as one trade when its fills form several flat runs", () => {
    // Two round trips of the same symbol, sequential rather than overlapping.
    // On their own they are two trades; a merge says the trader wants one.
    const executions = [
      fill({ side: "buy", quantity: 10, price: 100, at: 1_000, orderId: "e1" }),
      fill({ side: "sell", quantity: 10, price: 110, at: 2_000, orderId: "x1" }),
      fill({ side: "buy", quantity: 5, price: 120, at: 3_000, orderId: "e2" }),
      fill({ side: "sell", quantity: 5, price: 130, at: 4_000, orderId: "x2" }),
    ];
    const ids = executions.map((execution) => execution.id);

    const overrides = [{ id: "o1", journalId: "j1", executionIds: ids, groups: [ids] }];

    const trades = projectTrades({ journal, executions, manualTrades: [], overrides });
    expect(trades).toHaveLength(1);
    expect(trades[0]?.fills).toHaveLength(4);
    expect(trades[0]?.fills.reduce((sum, row) => sum + row.quantity, 0)).toBe(30);
  });
});
