import { beforeEach, describe, expect, it } from "vitest";
import { clearChartMarkers, focusTradeOnChart } from "./chart-focus";
import type { Trade, TradeFill } from "./trade";
import type { ChartApi, ChartShapeOptions, ChartPoint } from "@atlas/types/chart";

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

interface FakeChart {
  chart: ChartApi;
  created: { point: ChartPoint; options: ChartShapeOptions }[];
  removed: string[];
  symbol: () => string;
}

function fakeChart(symbol = "NSE:INFY", overrides: Partial<ChartApi> = {}): FakeChart {
  let current = symbol;
  const created: FakeChart["created"] = [];
  const removed: string[] = [];

  const chart: ChartApi = {
    symbol: () => current,
    setSymbol: async (next) => {
      current = next;
    },
    createShape: (point, options) => {
      created.push({ point, options });
      return `entity-${created.length}`;
    },
    removeEntity: (id) => {
      removed.push(id);
    },
    setVisibleRange: () => {},
    ...overrides,
  };

  return { chart, created, removed, symbol: () => current };
}

beforeEach(() => {
  // `owned` is module state; each test starts with no markers of its own.
  clearChartMarkers(null);
});

describe("focusTradeOnChart", () => {
  it("draws one arrow per fill and frames the trade", async () => {
    const fake = fakeChart("NSE:RELIANCE");
    const ranges: { from: number; to: number }[] = [];
    fake.chart.setVisibleRange = (range) => ranges.push(range);

    const drawn = await focusTradeOnChart(roundTrip(), {
      chart: fake.chart,
      hostSymbol: "NSE:RELIANCE",
    });

    expect(drawn).toBe(true);
    expect(fake.created.map((entry) => entry.options.shape)).toEqual(["arrow_up", "arrow_down"]);
    expect(fake.created.map((entry) => entry.options.text)).toEqual(["E", "X"]);
    expect(fake.created[0]?.options.disableSave).toBe(true);
    expect(fake.created[0]?.options.lock).toBe(true);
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

  it("replaces its own markers and leaves foreign entities alone", async () => {
    const fake = fakeChart("NSE:RELIANCE");

    await focusTradeOnChart(roundTrip(), { chart: fake.chart, hostSymbol: "NSE:RELIANCE" });
    await focusTradeOnChart(roundTrip(), { chart: fake.chart, hostSymbol: "NSE:RELIANCE" });

    expect(fake.removed).toEqual(["entity-1", "entity-2"]);
    expect(fake.created).toHaveLength(4);
  });

  it("reports false when the chart cannot draw shapes", async () => {
    const fake = fakeChart("NSE:RELIANCE", { createShape: undefined });

    const drawn = await focusTradeOnChart(roundTrip(), {
      chart: fake.chart,
      hostSymbol: "NSE:RELIANCE",
    });

    expect(drawn).toBe(false);
    expect(fake.created).toHaveLength(0);
  });
});

describe("clearChartMarkers", () => {
  it("removes only the ids it created", async () => {
    const fake = fakeChart("NSE:RELIANCE");
    await focusTradeOnChart(roundTrip(), { chart: fake.chart, hostSymbol: "NSE:RELIANCE" });

    clearChartMarkers(fake.chart);
    expect(fake.removed).toEqual(["entity-1", "entity-2"]);

    clearChartMarkers(fake.chart);
    expect(fake.removed).toEqual(["entity-1", "entity-2"]);
  });
});
