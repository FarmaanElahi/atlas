import { describe, expect, it, vi } from "vitest";

import type { ChartWidget, Datafeed, SymbolInfo } from "@atlas/types/chart";
import { SymbolsApi } from "./symbols";

function widget(datafeed: Pick<Datafeed, "resolveSymbol"> & Partial<Datafeed>) {
  return {
    _options: {
      datafeed: {
        subscribeQuotes: vi.fn(),
        unsubscribeQuotes: vi.fn(),
        searchSymbols: vi.fn(),
        ...datafeed,
      },
    },
  } as unknown as ChartWidget;
}

describe("SymbolsApi", () => {
  it("forwards the host symbol info", async () => {
    const info = {
      name: "RELIANCE",
      ticker: "NSEE2885:RELIANCE",
      description: "Reliance Industries",
      logo_urls: ["https://logo.example/reliance.svg"],
    };
    const resolveSymbol = vi.fn((_symbol: string, onResolve: (value: typeof info) => void) => {
      onResolve(info);
    });

    const symbols = new SymbolsApi(widget({ resolveSymbol }));

    const result = await symbols.resolve("NSEE2885:RELIANCE");

    expect(result).toBe(info);
    expect(resolveSymbol).toHaveBeenCalledTimes(1);
  });

  it("rejects when the host rejects", async () => {
    const resolveSymbol = vi.fn(
      (_symbol: string, _onResolve: unknown, onError: (reason: string) => void) => {
        onError("no symbol");
      },
    );

    const symbols = new SymbolsApi(widget({ resolveSymbol }));

    await expect(symbols.resolve("NSEE1134:APOLLO MICRO SYSTEMS")).rejects.toBe("no symbol");
  });

  it("calls the host once per input symbol", async () => {
    const resolveSymbol = vi.fn((symbol: string, onResolve: (info: SymbolInfo) => void) => {
      onResolve({ name: symbol, ticker: symbol, description: "" });
    });

    const symbols = new SymbolsApi(widget({ resolveSymbol }));

    const results = await Promise.all(["A", "A", "B"].map((symbol) => symbols.resolve(symbol)));

    expect(results.map((result) => result.name)).toEqual(["A", "A", "B"]);
    expect(resolveSymbol).toHaveBeenCalledTimes(3);
  });

  it("passes the exact input key to the host", async () => {
    const resolveSymbol = vi.fn((symbol: string, onResolve: (info: SymbolInfo) => void) => {
      onResolve({ name: "GERMAN", ticker: "NSEE766:GERMAN", description: "" });
    });

    const symbols = new SymbolsApi(widget({ resolveSymbol }));

    const input = "NSEE766:GERMAN ";
    const result = await symbols.resolve(input);

    expect(result.name).toBe("GERMAN");
    expect(resolveSymbol).toHaveBeenCalledWith(input, expect.any(Function), expect.any(Function));
  });

  it("rejects when resolveSymbol throws synchronously", async () => {
    const resolveSymbol = vi.fn(() => {
      throw new Error("bad symbol");
    });

    const symbols = new SymbolsApi(widget({ resolveSymbol }));

    await expect(symbols.resolve("BROKEN")).rejects.toThrow("bad symbol");
  });

  it("lets the host batch many results", async () => {
    const flushes: string[][] = [];
    const pending = new Map<string, (info: SymbolInfo) => void>();
    let scheduled = false;

    const resolveSymbol = (symbol: string, onResolve: (info: SymbolInfo) => void) => {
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

    const symbols = new SymbolsApi(widget({ resolveSymbol }));

    const results = await Promise.all(["A", "B", "C"].map((symbol) => symbols.resolve(symbol)));

    expect(results.map((result) => result.name)).toEqual(["A", "B", "C"]);
    expect(flushes).toEqual([["A", "B", "C"]]);
  });

  it("forwards symbol search arguments and results", async () => {
    const items = [
      {
        symbol: "RELIANCE-EQ",
        full_name: "RELIANCE INDUSTRIES",
        name: "RELIANCE INDUSTRIES",
        ticker: "NSEE2885:RELIANCE INDUSTRIES",
        exchange: "NSE",
      },
    ];
    const searchSymbols = vi.fn(
      (
        _query: string,
        _exchange: string,
        _type: string,
        onResult: (results: typeof items) => void,
      ) => onResult(items),
    );

    const symbols = new SymbolsApi(
      widget({ searchSymbols } as unknown as Pick<Datafeed, "resolveSymbol"> & Partial<Datafeed>),
    );

    await expect(symbols.search("RELIANCE", "NSE", "stock")).resolves.toEqual(items);
    expect(searchSymbols).toHaveBeenCalledWith(
      "RELIANCE",
      "NSE",
      "stock",
      expect.any(Function),
      expect.any(Function),
    );
  });
});
