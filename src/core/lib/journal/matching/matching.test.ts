import { describe, expect, it } from "vitest";
import { summarizeTrades } from "../summary";
import type {
  Execution,
  MatchingPolicy,
  OrderSide,
  PlatformSymbol,
  ProductBucket,
  Trade,
} from "../types";
import { deriveTrades } from "./index";

let sequence = 0;

interface FillInput {
  side: OrderSide;
  quantity: number;
  price: number;
  executedAt: number;
  accountId?: string;
  symbol?: PlatformSymbol;
  product?: ProductBucket;
  fee?: number;
  orderId?: string;
}

function fill(input: FillInput): Execution {
  sequence += 1;
  const symbol = input.symbol ?? { exchange: "NSE", tradingSymbol: "RELIANCE" };

  return {
    id: `${input.accountId ?? "zerodha:A"}|${sequence}`,
    accountId: input.accountId ?? "zerodha:A",
    broker: "zerodha",
    brokerTradeId: `trade-${sequence}`,
    orderId: input.orderId ?? `order-${sequence}`,
    symbol,
    side: input.side,
    quantity: input.quantity,
    price: input.price,
    fee: input.fee ?? 0,
    product: input.product ?? "unknown",
    executedAt: input.executedAt,
    importId: "import-1",
  };
}

function at(trades: Trade[], index: number): Trade {
  const trade = trades[index];
  if (!trade) throw new Error(`Expected a trade at index ${index}`);
  return trade;
}

function single(executions: Execution[], policy: MatchingPolicy = "fifo"): Trade {
  return at(deriveTrades(executions, policy), 0);
}

describe("deriveTrades", () => {
  it("derives one closed long trade", () => {
    const trade = single([
      fill({ side: "buy", quantity: 10, price: 100, executedAt: 1_000 }),
      fill({ side: "sell", quantity: 10, price: 110, executedAt: 2_000 }),
    ]);

    expect(trade).toMatchObject({
      direction: "long",
      status: "win",
      quantity: 10,
      openQuantity: 0,
      avgEntryPrice: 100,
      avgExitPrice: 110,
      grossPnl: 100,
      netPnl: 100,
      returnPct: 10,
      openedAt: 1_000,
      closedAt: 2_000,
      durationMs: 1_000,
      executionCount: 2,
    });
    expect(trade.legs).toHaveLength(2);
  });

  it("leaves a partially exited trade open with realised P&L", () => {
    const trade = single([
      fill({ side: "buy", quantity: 10, price: 100, executedAt: 1_000 }),
      fill({ side: "sell", quantity: 4, price: 110, executedAt: 2_000 }),
    ]);

    expect(trade).toMatchObject({
      status: "open",
      quantity: 10,
      openQuantity: 6,
      avgExitPrice: 110,
      grossPnl: 40,
      closedAt: null,
      durationMs: null,
    });
  });

  it("never matches across accounts", () => {
    const trades = deriveTrades(
      [
        fill({ side: "buy", quantity: 10, price: 100, executedAt: 1_000, accountId: "zerodha:A" }),
        fill({ side: "sell", quantity: 10, price: 110, executedAt: 2_000, accountId: "zerodha:B" }),
      ],
      "fifo",
    );

    expect(trades).toHaveLength(2);
    expect(trades.map((trade) => trade.status)).toEqual(["open", "open"]);
  });

  it("never shares a bucket between intraday and delivery", () => {
    const trades = deriveTrades(
      [
        fill({ side: "buy", quantity: 10, price: 100, executedAt: 1_000, product: "intraday" }),
        fill({ side: "sell", quantity: 10, price: 110, executedAt: 2_000, product: "delivery" }),
      ],
      "fifo",
    );

    expect(trades).toHaveLength(2);
  });

  it("flips a position into a second trade", () => {
    const trades = deriveTrades(
      [
        fill({ side: "buy", quantity: 10, price: 100, executedAt: 1_000 }),
        fill({ side: "sell", quantity: 15, price: 110, executedAt: 2_000 }),
      ],
      "fifo",
    );

    expect(trades).toHaveLength(2);

    const long = at(trades, 1);
    const short = at(trades, 0);

    expect(long).toMatchObject({ direction: "long", status: "win", netPnl: 100 });
    expect(short).toMatchObject({
      direction: "short",
      status: "open",
      quantity: 5,
      openQuantity: 5,
      avgEntryPrice: 110,
      openedAt: 2_000,
    });
  });

  it("applies fees against net P&L", () => {
    const trade = single([
      fill({ side: "buy", quantity: 10, price: 100, executedAt: 1_000, fee: 12 }),
      fill({ side: "sell", quantity: 10, price: 110, executedAt: 2_000, fee: 8 }),
    ]);

    expect(trade.grossPnl).toBe(100);
    expect(trade.fees).toBe(20);
    expect(trade.netPnl).toBe(80);
  });
});

describe("matching policies", () => {
  const ladder = (): Execution[] => [
    fill({ side: "buy", quantity: 10, price: 100, executedAt: 1_000 }),
    fill({ side: "buy", quantity: 10, price: 120, executedAt: 2_000 }),
    fill({ side: "sell", quantity: 10, price: 130, executedAt: 3_000 }),
  ];

  it("fifo closes the oldest lot", () => {
    const trade = single(ladder(), "fifo");
    expect(trade.netPnl).toBe(300);
    expect(trade.openQuantity).toBe(10);
  });

  it("lifo closes the newest lot", () => {
    const trade = single(ladder(), "lifo");
    expect(trade.netPnl).toBe(100);
    expect(trade.openQuantity).toBe(10);
  });

  it("wavg closes at the weighted average cost", () => {
    const trade = single(ladder(), "wavg");
    expect(trade.netPnl).toBe(200);
    expect(trade.openQuantity).toBe(10);
  });
});

describe("summarizeTrades", () => {
  it("reports filter totals and closed-trade win rate", () => {
    const trades = deriveTrades(
      [
        fill({
          side: "buy",
          quantity: 10,
          price: 100,
          executedAt: 1_000,
          symbol: { exchange: "NSE", tradingSymbol: "AAA" },
        }),
        fill({
          side: "sell",
          quantity: 10,
          price: 110,
          executedAt: 2_000,
          symbol: { exchange: "NSE", tradingSymbol: "AAA" },
        }),
        fill({
          side: "buy",
          quantity: 10,
          price: 200,
          executedAt: 3_000,
          symbol: { exchange: "NSE", tradingSymbol: "BBB" },
        }),
        fill({
          side: "sell",
          quantity: 10,
          price: 190,
          executedAt: 4_000,
          symbol: { exchange: "NSE", tradingSymbol: "BBB" },
        }),
        fill({
          side: "buy",
          quantity: 5,
          price: 50,
          executedAt: 5_000,
          symbol: { exchange: "NSE", tradingSymbol: "CCC" },
        }),
      ],
      "fifo",
    );

    const totals = summarizeTrades(trades);

    expect(totals.count).toBe(3);
    expect(totals.netPnl).toBe(0);
    expect(totals.winRate).toBe(50);
    expect(totals.avgWin).toBe(100);
    expect(totals.avgLoss).toBe(-100);
  });
});
