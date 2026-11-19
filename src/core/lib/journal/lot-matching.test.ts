import { describe, expect, it } from "vitest";
import { matchLots, type MatchedOrder } from "./lot-matching";
import { summarizeTrade } from "./trade";

function order(
  partial: Partial<MatchedOrder> & {
    side: MatchedOrder["side"];
    quantity: number;
    price: number;
    at: number;
  },
): MatchedOrder {
  return {
    orderId: `o-${partial.at}-${partial.side}`,
    fee: 0,
    executionIds: [],
    ...partial,
  };
}

function summarize(run: ReturnType<typeof matchLots>[number]) {
  return summarizeTrade({
    id: "t",
    journalId: "j",
    source: "imported",
    accountId: "a",
    realizedCost: run.realizedCost,
    symbol: { exchange: "NSE", tradingSymbol: "X" },
    direction: run.direction,
    fills: run.fills,
    notes: "",
    tags: [],
    stopLoss: null,
    target: null,
    createdAt: 0,
    updatedAt: 0,
  });
}

const ladder = [
  order({ side: "buy", quantity: 10, price: 100, at: 1_000 }),
  order({ side: "buy", quantity: 10, price: 120, at: 2_000 }),
  order({ side: "sell", quantity: 4, price: 130, at: 3_000 }),
];

describe("matchLots", () => {
  it("varies realised P&L by policy while the trade is open", () => {
    const fifo = matchLots(ladder, "fifo")[0];
    const lifo = matchLots(ladder, "lifo")[0];
    const wavg = matchLots(ladder, "wavg")[0];

    // 4 sold at 130: fifo consumes 100, lifo 120, wavg 110.
    expect(ladder.length).toBe(3);
    expect(fifo?.fills.find((fill) => fill.side === "sell")?.quantity).toBe(4);
    expect(summarize(fifo!).netPnl).toBe(120);
    expect(summarize(lifo!).netPnl).toBe(40);
    expect(summarize(wavg!).netPnl).toBe(80);
  });

  it("leaves the remainder open with a policy-dependent basis", () => {
    const fifo = matchLots(ladder, "fifo")[0];
    const lifo = matchLots(ladder, "lifo")[0];

    expect(fifo?.openQuantity).toBe(16);
    expect(fifo?.openCost).toBeCloseTo(10 * 120 + 6 * 100, 6);
    expect(lifo?.openCost).toBeCloseTo(10 * 100 + 6 * 120, 6);
  });

  it("agrees once the position is flat", () => {
    const closed = [...ladder, order({ side: "sell", quantity: 16, price: 130, at: 4_000 })];

    const totals = ["fifo", "lifo", "wavg"].map(
      (policy) => summarize(matchLots(closed, policy as "fifo")[0]!).netPnl,
    );

    expect(new Set(totals).size).toBe(1);
  });

  it("closes the trade when entries equal exits and starts a new one", () => {
    const runs = matchLots(
      [
        order({ side: "buy", quantity: 10, price: 100, at: 1_000 }),
        order({ side: "sell", quantity: 10, price: 110, at: 2_000 }),
        order({ side: "buy", quantity: 5, price: 200, at: 3_000 }),
      ],
      "fifo",
    );

    expect(runs).toHaveLength(2);
    expect(runs[0]?.openQuantity).toBe(0);
    expect(runs[1]?.openQuantity).toBe(5);
  });
});
