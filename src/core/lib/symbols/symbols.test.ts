import { beforeEach, describe, expect, it, vi } from "vitest";

const chartHook = vi.hoisted(() => ({
  current: null as ((widget: any) => void) | null,
}));

vi.mock("../../patch/tradingview", () => ({
  onChartWidget: (hook: (widget: any) => void) => {
    chartHook.current = hook;
    return () => {};
  },
}));

import { UnsupportedError } from "../unsupported-error";
import { Symbols } from "./symbols";

function trigger(widget: any): void {
  chartHook.current?.(widget);
}

describe("Symbols", () => {
  beforeEach(() => {
    chartHook.current = null;
  });

  it("resolves through the host datafeed", async () => {
    const resolveSymbol = vi.fn((symbol: string, onResolve: (info: any) => void) => {
      onResolve({
        name: "RELIANCE",
        ticker: "NSEE2885:RELIANCE",
        description: "Reliance Industries",
        logo_urls: ["https://logo.example/reliance.svg"],
      });
    });

    const symbols = new Symbols();
    trigger({ _options: { datafeed: { resolveSymbol } } });

    const result = await symbols.resolve("NSEE2885:RELIANCE");

    expect(result).toEqual({
      symbol: "NSEE2885:RELIANCE",
      name: "RELIANCE",
      ticker: "NSEE2885:RELIANCE",
      description: "Reliance Industries",
      logoUrl: "https://logo.example/reliance.svg",
      resolved: true,
    });
    expect(resolveSymbol).toHaveBeenCalledTimes(1);
  });

  it("falls back to the raw symbol when the host rejects it", async () => {
    const resolveSymbol = vi.fn((_symbol: string, _onResolve: unknown, onError: () => void) => {
      onError();
    });

    const symbols = new Symbols();
    trigger({ _options: { datafeed: { resolveSymbol } } });

    const result = await symbols.resolve("NSEE1134:APOLLO MICRO SYSTEMS");

    expect(result).toEqual({
      symbol: "NSEE1134:APOLLO MICRO SYSTEMS",
      name: "NSEE1134:APOLLO MICRO SYSTEMS",
      ticker: "NSEE1134:APOLLO MICRO SYSTEMS",
      description: "",
      logoUrl: null,
      resolved: false,
    });
  });

  it("deduplicates host calls for repeated keys", async () => {
    const resolveSymbol = vi.fn((symbol: string, onResolve: (info: any) => void) => {
      onResolve({ name: symbol, ticker: symbol, description: "" });
    });

    const symbols = new Symbols();
    trigger({ _options: { datafeed: { resolveSymbol } } });

    const results = await symbols.resolveMany(["A", "A", "B"]);

    expect(results.map((result) => result.symbol)).toEqual(["A", "A", "B"]);
    expect(resolveSymbol).toHaveBeenCalledTimes(2);
  });

  it("deduplicates different raw keys that trim to the same host key", async () => {
    const resolveSymbol = vi.fn((symbol: string, onResolve: (info: any) => void) => {
      onResolve({ name: symbol, ticker: symbol, description: "" });
    });

    const symbols = new Symbols();
    trigger({ _options: { datafeed: { resolveSymbol } } });

    const results = await symbols.resolveMany(["A", "A ", " A"]);

    expect(results.map((result) => result.symbol)).toEqual(["A", "A ", " A"]);
    expect(results.every((result) => result.resolved)).toBe(true);
    expect(resolveSymbol).toHaveBeenCalledTimes(1);
    expect(resolveSymbol).toHaveBeenCalledWith("A", expect.any(Function), expect.any(Function));
  });

  it("preserves the exact input key while resolving the trimmed key", async () => {
    const resolveSymbol = vi.fn((symbol: string, onResolve: (info: any) => void) => {
      onResolve({ name: "GERMAN", ticker: "NSEE766:GERMAN", description: "" });
    });

    const symbols = new Symbols();
    trigger({ _options: { datafeed: { resolveSymbol } } });

    const input = "NSEE766:GERMAN ";
    const [result] = await symbols.resolveMany([input]);

    expect(result?.symbol).toBe(input);
    expect(result?.resolved).toBe(true);
    expect(result?.name).toBe("GERMAN");
    expect(resolveSymbol).toHaveBeenCalledWith(
      "NSEE766:GERMAN",
      expect.any(Function),
      expect.any(Function),
    );
  });

  it("returns an empty result for an empty input", async () => {
    const symbols = new Symbols();
    trigger({});

    expect(await symbols.resolveMany([])).toEqual([]);
    const [blank] = await symbols.resolveMany(["   "]);
    expect(blank?.symbol).toBe("   ");
    expect(blank?.resolved).toBe(false);
  });

  it("treats a null success payload as a failed resolution", async () => {
    const resolveSymbol = vi.fn((_symbol: string, onResolve: (info: any) => void) => {
      onResolve(null);
    });

    const symbols = new Symbols();
    trigger({ _options: { datafeed: { resolveSymbol } } });

    const result = await symbols.resolve("A");
    expect(result.resolved).toBe(false);
    expect(result.name).toBe("A");
  });

  it("reads a string logo_urls value", async () => {
    const resolveSymbol = vi.fn((_symbol: string, onResolve: (info: any) => void) => {
      onResolve({ name: "A", ticker: "A", description: "", logo_urls: "https://logo" });
    });

    const symbols = new Symbols();
    trigger({ _options: { datafeed: { resolveSymbol } } });

    expect((await symbols.resolve("A")).logoUrl).toBe("https://logo");
  });

  it("reads an array logo_urls value", async () => {
    const resolveSymbol = vi.fn((_symbol: string, onResolve: (info: any) => void) => {
      onResolve({
        name: "A",
        ticker: "A",
        description: "",
        logo_urls: ["https://logo", "https://fallback"],
      });
    });

    const symbols = new Symbols();
    trigger({ _options: { datafeed: { resolveSymbol } } });

    expect((await symbols.resolve("A")).logoUrl).toBe("https://logo");
  });

  it("settles a synchronous resolveSymbol throw as a plain symbol", async () => {
    const resolveSymbol = vi.fn(() => {
      throw new Error("bad symbol");
    });

    const symbols = new Symbols();
    trigger({ _options: { datafeed: { resolveSymbol } } });

    const result = await symbols.resolve("BROKEN");

    expect(result.resolved).toBe(false);
    expect(result.name).toBe("BROKEN");
  });

  it("still resolves when chartReady rejects", async () => {
    const resolveSymbol = vi.fn((_symbol: string, onResolve: (info: any) => void) => {
      onResolve({ name: "A", ticker: "A", description: "" });
    });

    const symbols = new Symbols();
    trigger({
      chartReady: () => Promise.reject(new Error("no chart")),
      _options: { datafeed: { resolveSymbol } },
    });

    expect((await symbols.resolve("A")).resolved).toBe(true);
  });

  it("issues one host batch for many results", async () => {
    const flushes: string[][] = [];
    const pending = new Map<string, (info: any) => void>();
    let scheduled = false;

    const resolveSymbol = (symbol: string, onResolve: (info: any) => void) => {
      pending.set(symbol, onResolve);
      if (scheduled) return;
      scheduled = true;

      // Mirrors the host's resolveSymbol: collect calls in one tick, flush once.
      queueMicrotask(() => {
        scheduled = false;
        const batch = [...pending.entries()];
        pending.clear();
        flushes.push(batch.map(([symbol]) => symbol));
        for (const [item, resolve] of batch) {
          resolve({ name: item, ticker: item, description: "" });
        }
      });
    };

    const symbols = new Symbols();
    trigger({ _options: { datafeed: { resolveSymbol } } });

    const results = await symbols.resolveMany(["A", "B", "C"]);

    expect(results.map((result) => result.symbol)).toEqual(["A", "B", "C"]);
    expect(flushes).toEqual([["A", "B", "C"]]);
  });

  it("reads the datafeed from widget.options as well as widget._options", async () => {
    const resolveSymbol = vi.fn((_symbol: string, onResolve: (info: any) => void) => {
      onResolve({ name: "A", ticker: "A", description: "" });
    });

    const symbols = new Symbols();
    trigger({ options: { datafeed: { resolveSymbol } } });

    expect((await symbols.resolve("A")).resolved).toBe(true);
  });

  it("reads a datafeed exposed directly on the widget", async () => {
    const resolveSymbol = vi.fn((_symbol: string, onResolve: (info: any) => void) => {
      onResolve({ name: "A", ticker: "A", description: "" });
    });

    const symbols = new Symbols();
    trigger({ datafeed: { resolveSymbol } });

    expect((await symbols.resolve("A")).resolved).toBe(true);
  });

  it("falls back when no datafeed is available", async () => {
    const symbols = new Symbols();
    trigger({});

    const result = await symbols.resolve("NSE:RELIANCE");

    expect(result.resolved).toBe(false);
    expect(result.name).toBe("NSE:RELIANCE");
  });

  it("keeps search unsupported until PR4", async () => {
    const symbols = new Symbols();

    await expect(symbols.search("REL")).rejects.toBeInstanceOf(UnsupportedError);
  });
});
