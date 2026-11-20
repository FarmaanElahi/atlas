import { beforeEach, describe, expect, it } from "vitest";
import { clearChartMarkers, focusFillOnChart, focusTradeOnChart } from "./chart-focus";
import type { Trade, TradeFill } from "./trade";
import type { ChartApi, ExecutionShapeApi } from "@atlas/types/chart";

function fill(
  partial: Partial<TradeFill> & { side: TradeFill["side"]; quantity: number; price: number },
): TradeFill {
  return {
    id: `fill-${partial.side}-${partial.at ?? 0}`,
    at: 1_000,
    fee: 0,
    executionIds: [],
    ...partial,
  };
}

function trade(fills: TradeFill[], id = "trade-1"): Trade {
  return {
    id,
    journalId: "journal-1",
    symbol: { exchange: "NSE", tradingSymbol: "RELIANCE" },
    direction: "long",
    source: "imported",
    accountId: "zerodha:A",
    fills,
    notes: "",
    tags: [],
    stopLoss: null,
    target: null,
    createdAt: 0,
    updatedAt: 0,
  };
}

const roundTrip = (id = "trade-1") =>
  trade(
    [
      fill({ side: "buy", quantity: 10, price: 100, at: 60_000 }),
      fill({ side: "sell", quantity: 10, price: 110, at: 120_000 }),
    ],
    id,
  );

interface FakeShape extends ExecutionShapeApi {
  calls: string[];
  removed: boolean;
}

interface FakeChart {
  chart: ChartApi;
  shapes: FakeShape[];
  symbol: () => string;
  fireInterval: () => void;
  intervalSubscribed: () => boolean;
}

function fakeChart(symbol = "NSE:INFY", overrides: Partial<ChartApi> = {}): FakeChart {
  let current = symbol;
  const shapes: FakeShape[] = [];
  let intervalHandler: (() => void) | null = null;

  const chart: ChartApi = {
    onIntervalChanged: () => ({
      subscribe: (_context, callback) => {
        intervalHandler = callback;
      },
      unsubscribe: () => {
        intervalHandler = null;
      },
    }),
    symbol: () => current,
    setSymbol: async (next) => {
      current = next;
    },
    createExecutionShape: async () => {
      const shape: FakeShape = {
        calls: [],
        removed: false,
        setText: (text) => {
          shape.calls.push(`text:${text}`);
        },
        setTooltip: (tooltip) => {
          shape.calls.push(`tooltip:${tooltip}`);
        },
        setTextColor: (color) => {
          shape.calls.push(`textColor:${color}`);
        },
        setArrowColor: (color) => {
          shape.calls.push(`arrowColor:${color}`);
        },
        setDirection: (direction) => {
          shape.calls.push(`direction:${direction}`);
        },
        setTime: (time) => {
          shape.calls.push(`time:${time}`);
        },
        setPrice: (price) => {
          shape.calls.push(`price:${price}`);
        },
        setArrowHeight: (height) => {
          shape.calls.push(`height:${height}`);
        },
        setArrowSpacing: (spacing) => {
          shape.calls.push(`spacing:${spacing}`);
        },
        remove: () => {
          shape.removed = true;
        },
      };
      shapes.push(shape);
      return shape;
    },
    setVisibleRange: () => {},
    ...overrides,
  };

  return {
    chart,
    shapes,
    symbol: () => current,
    fireInterval: () => intervalHandler?.(),
    intervalSubscribed: () => intervalHandler !== null,
  };
}

const target = { hostSymbol: "NSE:RELIANCE" };

beforeEach(() => {
  // `owned` is module state; each test starts with no markers of its own.
  clearChartMarkers();
});

describe("focusTradeOnChart", () => {
  it("draws one execution shape per fill with price, side, and quantity", async () => {
    const fake = fakeChart("NSE:RELIANCE");
    const ranges: { from: number; to: number }[] = [];
    fake.chart.setVisibleRange = (range) => ranges.push(range);

    const result = await focusTradeOnChart(roundTrip(), { chart: fake.chart, ...target });

    expect(result).toBe("drawn");
    expect(fake.shapes).toHaveLength(2);
    expect(fake.shapes[0]?.calls).toContain("text:@100 Buy 10");
    expect(fake.shapes[0]?.calls).toContain("tooltip:Entry · @100 Buy 10");
    expect(fake.shapes[0]?.calls).toContain("direction:buy");
    expect(fake.shapes[1]?.calls).toContain("text:@110 Sell 10");
    expect(fake.shapes[1]?.calls).toContain("direction:sell");
    expect(ranges).toHaveLength(1);
  });

  it("clears everything on a second click on the same trade", async () => {
    const fake = fakeChart("NSE:RELIANCE");

    expect(await focusTradeOnChart(roundTrip(), { chart: fake.chart, ...target })).toBe("drawn");
    expect(await focusTradeOnChart(roundTrip(), { chart: fake.chart, ...target })).toBe("cleared");

    expect(fake.shapes).toHaveLength(2);
    expect(fake.shapes.every((shape) => shape.removed)).toBe(true);
  });

  it("redraws when another trade is focused", async () => {
    const fake = fakeChart("NSE:RELIANCE");

    await focusTradeOnChart(roundTrip("trade-a"), { chart: fake.chart, ...target });
    await focusTradeOnChart(roundTrip("trade-b"), { chart: fake.chart, ...target });

    expect(fake.shapes).toHaveLength(4);
    expect(fake.shapes[0]?.removed).toBe(true);
    expect(fake.shapes[1]?.removed).toBe(true);
    expect(fake.shapes[2]?.removed).toBe(false);
    expect(fake.shapes[3]?.removed).toBe(false);
  });

  it("switches the symbol only when the chart is elsewhere", async () => {
    const fake = fakeChart("NSE:INFY");
    let switches = 0;
    const setSymbol = fake.chart.setSymbol;
    fake.chart.setSymbol = async (next) => {
      switches += 1;
      await setSymbol?.(next);
    };

    await focusTradeOnChart(roundTrip(), { chart: fake.chart, ...target });
    expect(switches).toBe(1);
    expect(fake.symbol()).toBe("NSE:RELIANCE");

    await focusTradeOnChart(roundTrip(), { chart: fake.chart, ...target });
    expect(switches).toBe(1);
  });

  it("redraws the current selection when the interval changes", async () => {
    const fake = fakeChart("NSE:RELIANCE");
    await focusTradeOnChart(roundTrip(), { chart: fake.chart, ...target });
    expect(fake.shapes).toHaveLength(2);

    fake.fireInterval();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(fake.shapes).toHaveLength(4);
    expect(fake.shapes[0]?.removed).toBe(true);
    expect(fake.shapes[1]?.removed).toBe(true);
    expect(fake.shapes[2]?.removed).toBe(false);
    expect(fake.shapes[3]?.removed).toBe(false);
  });

  it("stops listening to intervals when the markers clear", async () => {
    const fake = fakeChart("NSE:RELIANCE");
    await focusTradeOnChart(roundTrip(), { chart: fake.chart, ...target });
    expect(fake.intervalSubscribed()).toBe(true);

    await focusTradeOnChart(roundTrip(), { chart: fake.chart, ...target });

    expect(fake.intervalSubscribed()).toBe(false);
  });

  it("starts listening again on the next draw", async () => {
    const fake = fakeChart("NSE:RELIANCE");
    await focusTradeOnChart(roundTrip(), { chart: fake.chart, ...target });
    await focusTradeOnChart(roundTrip(), { chart: fake.chart, ...target });
    expect(fake.intervalSubscribed()).toBe(false);

    await focusTradeOnChart(roundTrip(), { chart: fake.chart, ...target });
    expect(fake.intervalSubscribed()).toBe(true);
  });

  it("moves the listener when the chart instance changes", async () => {
    const first = fakeChart("NSE:RELIANCE");
    const second = fakeChart("NSE:RELIANCE");

    await focusTradeOnChart(roundTrip("trade-a"), { chart: first.chart, ...target });
    await focusTradeOnChart(roundTrip("trade-b"), { chart: second.chart, ...target });

    expect(first.intervalSubscribed()).toBe(false);
    expect(second.intervalSubscribed()).toBe(true);
  });

  it("stays cleared after the interval changes", async () => {
    const fake = fakeChart("NSE:RELIANCE");
    await focusTradeOnChart(roundTrip(), { chart: fake.chart, ...target });
    await focusTradeOnChart(roundTrip(), { chart: fake.chart, ...target });

    fake.fireInterval();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(fake.shapes).toHaveLength(2);
    expect(fake.shapes.every((shape) => shape.removed)).toBe(true);
  });

  it("reports unsupported when the chart exposes no execution shapes", async () => {
    const fake = fakeChart("NSE:RELIANCE", { createExecutionShape: undefined });

    const result = await focusTradeOnChart(roundTrip(), { chart: fake.chart, ...target });

    expect(result).toBe("unsupported");
    expect(fake.shapes).toHaveLength(0);
  });
});

describe("focusFillOnChart", () => {
  it("draws only the chosen fill", async () => {
    const fake = fakeChart("NSE:RELIANCE");
    const trade = roundTrip();
    const exit = trade.fills[1]!;

    const result = await focusFillOnChart(trade, exit.id, { chart: fake.chart, ...target });

    expect(result).toBe("drawn");
    expect(fake.shapes).toHaveLength(1);
    expect(fake.shapes[0]?.calls).toContain("text:@110 Sell 10");
  });

  it("redraws the one fill when the interval changes", async () => {
    const fake = fakeChart("NSE:RELIANCE");
    const trade = roundTrip();
    await focusFillOnChart(trade, trade.fills[1]!.id, { chart: fake.chart, ...target });

    fake.fireInterval();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(fake.shapes).toHaveLength(2);
    expect(fake.shapes[1]?.calls).toContain("text:@110 Sell 10");
  });

  it("clears on a second click on the same fill", async () => {
    const fake = fakeChart("NSE:RELIANCE");
    const trade = roundTrip();
    const entry = trade.fills[0]!;

    await focusFillOnChart(trade, entry.id, { chart: fake.chart, ...target });
    const result = await focusFillOnChart(trade, entry.id, { chart: fake.chart, ...target });

    expect(result).toBe("cleared");
    expect(fake.shapes[0]?.removed).toBe(true);
  });

  it("replaces a whole-trade view with the one fill", async () => {
    const fake = fakeChart("NSE:RELIANCE");
    const trade = roundTrip();

    await focusTradeOnChart(trade, { chart: fake.chart, ...target });
    await focusFillOnChart(trade, trade.fills[0]!.id, { chart: fake.chart, ...target });

    expect(fake.shapes).toHaveLength(3);
    expect(fake.shapes[0]?.removed).toBe(true);
    expect(fake.shapes[1]?.removed).toBe(true);
    expect(fake.shapes[2]?.removed).toBe(false);
  });
});

describe("clearChartMarkers", () => {
  it("removes only the shapes it created", async () => {
    const fake = fakeChart("NSE:RELIANCE");
    await focusTradeOnChart(roundTrip(), { chart: fake.chart, ...target });

    expect(fake.intervalSubscribed()).toBe(true);

    clearChartMarkers();
    expect(fake.shapes.every((shape) => shape.removed)).toBe(true);
    expect(fake.intervalSubscribed()).toBe(false);

    clearChartMarkers();
    expect(fake.shapes.every((shape) => shape.removed)).toBe(true);
  });
});
