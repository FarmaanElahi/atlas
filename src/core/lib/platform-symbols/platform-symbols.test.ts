import { describe, expect, it, vi } from "vitest";
import type { SearchSymbolResultItem, SymbolInfo } from "@atlas/types/chart";
import type { SymbolsApi } from "../symbols/symbols";
import { PlatformSymbolsApi } from "./platform-symbols";

function row(overrides: Partial<SearchSymbolResultItem> = {}): SearchSymbolResultItem {
  return {
    symbol: "RELIANCE-EQ",
    full_name: "RELIANCE INDUSTRIES",
    name: "RELIANCE INDUSTRIES",
    description: "RELIANCE INDUSTRIES",
    exchange: "NSE",
    inst: "EQ",
    ticker: "NSEE2885:RELIANCE INDUSTRIES",
    logo_urls: ["https://logo.example/reliance.svg"],
    ...overrides,
  };
}

function symbols(
  search: SymbolsApi["search"],
  resolve: SymbolsApi["resolve"] = vi.fn(),
): SymbolsApi {
  return { search, resolve } as unknown as SymbolsApi;
}

describe("PlatformSymbolsApi", () => {
  it("resolves a platform symbol to the exact NSE equity host symbol", async () => {
    const search = vi.fn(async () => [
      row({ exchange: "BSE", ticker: "BSEE500325:RELIANCE INDUSTRIES" }),
      row(),
    ]);
    const api = new PlatformSymbolsApi(symbols(search));

    await expect(api.resolve({ exchange: "nse", tradingSymbol: "reliance" })).resolves.toEqual({
      exchange: "NSE",
      tradingSymbol: "RELIANCE",
      hostSymbol: "NSEE2885:RELIANCE INDUSTRIES",
      name: "RELIANCE INDUSTRIES",
      description: "RELIANCE INDUSTRIES",
      logoUrls: ["https://logo.example/reliance.svg"],
    });
    expect(search).toHaveBeenCalledWith("RELIANCE", "NSE", "EQ");
  });

  it("handles special characters in trading symbols", async () => {
    const search = vi.fn(async () => [
      row({
        symbol: "ARE&M-EQ",
        ticker: "NSEE100:AMARA RAJA ENERGY & MOBILITY",
        name: "AMARA RAJA ENERGY & MOBILITY",
      }),
    ]);
    const api = new PlatformSymbolsApi(symbols(search));

    await expect(api.resolve({ exchange: "NSE", tradingSymbol: "ARE&M" })).resolves.toMatchObject({
      tradingSymbol: "ARE&M",
      hostSymbol: "NSEE100:AMARA RAJA ENERGY & MOBILITY",
    });
  });

  it("returns null and caches a miss when no exact equity row exists", async () => {
    const search = vi.fn(async () => [
      row({ symbol: "RELIANCE-FUT", inst: "FUT" }),
      row({ exchange: "BSE" }),
    ]);
    const api = new PlatformSymbolsApi(symbols(search));

    await expect(api.resolve({ exchange: "NSE", tradingSymbol: "RELIANCE" })).resolves.toBeNull();
    await expect(api.resolve({ exchange: "NSE", tradingSymbol: "RELIANCE" })).resolves.toBeNull();
    expect(search).toHaveBeenCalledTimes(1);
  });

  it("does not cache a transport failure", async () => {
    const search = vi.fn(async () => {
      throw new Error("host search failed");
    });
    const api = new PlatformSymbolsApi(symbols(search));

    await expect(api.resolve({ exchange: "NSE", tradingSymbol: "RELIANCE" })).resolves.toBeNull();
    await expect(api.resolve({ exchange: "NSE", tradingSymbol: "RELIANCE" })).resolves.toBeNull();
    expect(search).toHaveBeenCalledTimes(2);
  });

  it("reverse-maps a host symbol through resolve", async () => {
    const info: SymbolInfo = {
      name: "RELIANCE",
      ticker: "NSEE2885:RELIANCE INDUSTRIES",
      description: "RELIANCE INDUSTRIES",
      exchange: "NSE",
      logo_urls: ["https://logo.example/reliance.svg"],
    };
    const resolve = vi.fn(async () => info);
    const api = new PlatformSymbolsApi(symbols(vi.fn(), resolve));

    await expect(api.toPlatform("NSEE2885:RELIANCE INDUSTRIES")).resolves.toEqual({
      exchange: "NSE",
      tradingSymbol: "RELIANCE",
    });
  });

  it("returns null when the host cannot supply exchange and trading symbol", async () => {
    const resolve = vi.fn(async () => ({ name: "", description: "" }));
    const api = new PlatformSymbolsApi(symbols(vi.fn(), resolve));

    await expect(api.toPlatform("BROKEN")).resolves.toBeNull();
  });
});
