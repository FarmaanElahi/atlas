import { beforeEach, describe, expect, it } from "vitest";
import { clearChartMarkers, focusTradeOnChart } from "./chart-focus";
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

function trade(fills: TradeFill[]): Trade {
  return {
    id: "trade-1",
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

const roundTrip = () =>
  trade([
    fill({ side: "buy", quantity: 10, price: 100, at: 60_000 }),
    fill({ side: "sell", quantity: 10, price: 110, at: 120_000 }),
  ]);

interface FakeShape extends ExecutionShapeApi {
  calls: string[];
  removed: boolean;
}

interface FakeChart {
  chart: ChartApi;
  shapes: FakeShape[];
  symbol: () => string;
}

function fakeChart(symbol = "NSE:INFY", overrides: Partial<ChartApi> = {}): FakeChart {
  let current = symbol;
  const shapes: FakeShape[] = [];

  const chart: ChartApi = {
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

  return { chart, shapes, symbol: () => current };
}

beforeEach(() => {
  // `owned` is module state; each test starts with no markers of its own.
  clearChartMarkers();
});

describe("focusTradeOnChart", () => {
  it("draws one execution shape per fill with price, side, and quantity", async () => {
    const fake = fakeChart("NSE:RELIANCE");
    const ranges: { from: number; to: number }[] = [];
    fake.chart.setVisibleRange = (range) => ranges.push(range);

    const drawn = await focusTradeOnChart(roundTrip(), {
      chart: fake.chart,
      hostSymbol: "NSE:RELIANCE",
    });

    expect(drawn).toBe(true);
    expect(fake.shapes).toHaveLength(2);
    expect(fake.shapes[0]?.calls).toContain("text:@100 Buy 10");
    expect(fake.shapes[0]?.calls).toContain("tooltip:Entry · @100 Buy 10");
    expect(fake.shapes[0]?.calls).toContain("direction:buy");
    expect(fake.shapes[1]?.calls).toContain("text:@110 Sell 10");
    expect(fake.shapes[1]?.calls).toContain("direction:sell");
    expect(fake.shapes[0]?.calls).toContain("height:32");
    expect(ranges).toHaveLength(1);
  });

  it("switches the symbol only when the chart is elsewhere", async () => {
    const fake = fakeChart("NSE:INFY");
    let switches = 0;
    const setSymbol = fake.chart.setSymbol;
    fake.chart.setSymbol = async (next) => {
      switches += 1;
      await setSymbol?.(next);
    };

    await focusTradeOnChart(roundTrip(), { chart: fake.chart, hostSymbol: "NSE:RELIANCE" });
    expect(switches).toBe(1);
    expect(fake.symbol()).toBe("NSE:RELIANCE");

    await focusTradeOnChart(roundTrip(), { chart: fake.chart, hostSymbol: "NSE:RELIANCE" });
    expect(switches).toBe(1);
  });

  it("removes its own shapes on the next click", async () => {
    const fake = fakeChart("NSE:RELIANCE");

    await focusTradeOnChart(roundTrip(), { chart: fake.chart, hostSymbol: "NSE:RELIANCE" });
    await focusTradeOnChart(roundTrip(), { chart: fake.chart, hostSymbol: "NSE:RELIANCE" });

    expect(fake.shapes).toHaveLength(4);
    expect(fake.shapes[0]?.removed).toBe(true);
    expect(fake.shapes[1]?.removed).toBe(true);
    expect(fake.shapes[2]?.removed).toBe(false);
    expect(fake.shapes[3]?.removed).toBe(false);
  });

  it("slides a host-clamped window earlier so the first label is not clipped", async () => {
    const fake = fakeChart("NSE:RELIANCE");
    const ranges: { from: number; to: number }[] = [];
    let actual = { from: 0, to: 0 };

    fake.chart.setVisibleRange = (range) => {
      ranges.push(range);
      // The host clamps a short window to two days, anchored at the request.
      if (ranges.length === 1) actual = { from: range.from, to: range.from + 172_800 };
    };
    fake.chart.getVisibleRange = () => actual;

    await focusTradeOnChart(roundTrip(), { chart: fake.chart, hostSymbol: "NSE:RELIANCE" });

    const span = 172_800;
    expect(ranges).toHaveLength(2);
    expect(ranges[1]?.from).toBeLessThan(ranges[0]?.from ?? 0);
    expect((ranges[1]?.to ?? 0) - (ranges[1]?.from ?? 0)).toBe(span);
    // The first fill now has a quarter of the window to its left.
    expect(60 - (ranges[1]?.from ?? 0)).toBeGreaterThanOrEqual(Math.floor(span * 0.24));
  });

  it("reports false when the chart exposes no execution shapes", async () => {
    const fake = fakeChart("NSE:RELIANCE", { createExecutionShape: undefined });

    const drawn = await focusTradeOnChart(roundTrip(), {
      chart: fake.chart,
      hostSymbol: "NSE:RELIANCE",
    });

    expect(drawn).toBe(false);
    expect(fake.shapes).toHaveLength(0);
  });
});

describe("clearChartMarkers", () => {
  it("removes only the shapes it created", async () => {
    const fake = fakeChart("NSE:RELIANCE");
    await focusTradeOnChart(roundTrip(), { chart: fake.chart, hostSymbol: "NSE:RELIANCE" });

    clearChartMarkers();
    expect(fake.shapes.every((shape) => shape.removed)).toBe(true);

    clearChartMarkers();
    expect(fake.shapes.every((shape) => shape.removed)).toBe(true);
  });
});
