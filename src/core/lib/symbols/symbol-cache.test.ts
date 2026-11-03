import { describe, expect, it, vi } from "vitest";
import type { SymbolInfo } from "@atlas/types/chart";
import { SymbolCache } from "./symbol-cache";
import type { SymbolsApi } from "./symbols";

describe("SymbolCache", () => {
  it("deduplicates in-flight resolutions and reuses the cached result", async () => {
    const info = { ticker: "T", name: "Name" } as SymbolInfo;
    const resolve = vi.fn(async () => info);
    const cache = new SymbolCache({ resolve } as unknown as SymbolsApi);

    const first = cache.resolve("A");
    const second = cache.resolve("A");
    expect(resolve).toHaveBeenCalledTimes(1);
    await Promise.all([first, second]);
    expect(cache.get("A")).toBe(info);

    await cache.resolve("A");
    expect(resolve).toHaveBeenCalledTimes(1);
  });

  it("treats casing and surrounding whitespace as the same symbol", async () => {
    const info = { ticker: "T", name: "Name" } as SymbolInfo;
    const resolve = vi.fn(async () => info);
    const cache = new SymbolCache({ resolve } as unknown as SymbolsApi);

    await cache.resolve(" NSEE1:Tech Mahindra ");
    const cached = cache.get("nsee1:TECH MAHINDRA");

    expect(cached).toBe(info);
    await cache.resolve("NSEE1:tech mahindra");
    expect(resolve).toHaveBeenCalledTimes(1);
  });

  it("caches a failed resolution so rows do not retry after mount", async () => {
    const resolve = vi.fn(async () => {
      throw new Error("not found");
    });
    const cache = new SymbolCache({ resolve } as unknown as SymbolsApi);

    await expect(cache.resolve("MISSING")).resolves.toBeNull();
    expect(cache.get("missing")).toBeNull();
    await expect(cache.resolve("MISSING")).resolves.toBeNull();
    expect(resolve).toHaveBeenCalledTimes(1);
  });
});
