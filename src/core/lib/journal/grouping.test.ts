import { describe, expect, it } from "vitest";
import { importedTrades } from "./grouping";
import type { Execution } from "./types";

let seq = 0;

interface FillInput {
  side: Execution["side"];
  quantity: number;
  price: number;
  at: number;
  orderId?: string;
  brokerTradeId?: string;
  symbol?: Execution["symbol"];
}

function fill(input: FillInput): Execution {
  seq += 1;
  return {
    id: `zerodha:A|${seq}`,
    accountId: "zerodha:A",
    broker: "zerodha",
    brokerTradeId: input.brokerTradeId ?? `t${seq}`,
    orderId: input.orderId ?? `o${seq}`,
    symbol: input.symbol ?? { exchange: "NSE", tradingSymbol: "RELIANCE" },
    side: input.side,
    quantity: input.quantity,
    price: input.price,
    fee: 0,
    product: "unknown",
    executedAt: input.at,
    importId: "import-1",
  };
}

describe("importedTrades", () => {
  it("groups fills by order into one round-trip", () => {
    const trades = importedTrades(
      [
        fill({ side: "buy", quantity: 10, price: 100, at: 1_000, orderId: "entry" }),
        fill({ side: "sell", quantity: 10, price: 110, at: 2_000, orderId: "exit" }),
      ],
      "journal-1",
      "fifo",
    );

    expect(trades).toHaveLength(1);
    expect(trades[0]).toMatchObject({
      source: "imported",
      accountId: "zerodha:A",
      direction: "long",
      journalId: "journal-1",
    });
    expect(trades[0]?.fills).toHaveLength(2);
    expect(trades[0]?.fills.map((fill) => fill.side).sort()).toEqual(["buy", "sell"]);
    expect(trades[0]?.fills.every((fill) => fill.executionIds.length === 1)).toBe(true);
  });

  it("aggregates two fills of the same order into one fill", () => {
    const trades = importedTrades(
      [
        fill({ side: "buy", quantity: 5, price: 100, at: 1_000, orderId: "entry" }),
        fill({ side: "buy", quantity: 5, price: 102, at: 1_100, orderId: "entry" }),
        fill({ side: "sell", quantity: 10, price: 110, at: 2_000, orderId: "exit" }),
      ],
      "journal-1",
      "fifo",
    );

    expect(trades[0]?.fills).toHaveLength(2);
    expect(trades[0]?.fills[0]).toMatchObject({ quantity: 10, price: 101 });
  });

  it("uses a stable id for the same fills", () => {
    const executions = [
      fill({ side: "buy", quantity: 10, price: 100, at: 1_000, orderId: "entry" }),
      fill({ side: "sell", quantity: 10, price: 110, at: 2_000, orderId: "exit" }),
    ];

    const first = importedTrades(executions, "journal-1", "fifo")[0]?.id;
    const second = importedTrades(executions, "journal-1", "fifo")[0]?.id;
    expect(first).toBe(second);
  });

  it("keeps a partially closed position open", () => {
    const trades = importedTrades(
      [
        fill({ side: "buy", quantity: 10, price: 100, at: 1_000, orderId: "entry" }),
        fill({ side: "sell", quantity: 4, price: 110, at: 2_000, orderId: "exit" }),
      ],
      "journal-1",
      "fifo",
    );

    expect(trades).toHaveLength(1);
  });
});
