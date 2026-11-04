import { afterEach, describe, expect, it } from "vitest";
import { HalalStockApi } from "./halal";
import { HALAL_REQUEST, HALAL_RESPONSE } from "./protocol";
import type { HalalStockResult } from "./types";

const cleanups: Array<() => void> = [];

function result(symbol: string, status: HalalStockResult["status"]): HalalStockResult {
  return {
    symbol,
    name: `${symbol} Ltd`,
    status,
    verified: status !== "unverified",
    agency: status === "unverified" ? null : "Zamzam Capital",
    source: "https://screener.zamzam-capital.com/",
    reason: status === "unverified" ? "No status found." : null,
    checkedAt: 100,
  };
}

function bridge(resultFactory: (symbols: string[]) => HalalStockResult[]) {
  const listener = (event: MessageEvent) => {
    const data: unknown = event.data;
    if (typeof data !== "object" || data === null) return;
    const request = data as { type?: string; id?: string; symbols?: unknown };
    if (request.type !== HALAL_REQUEST || typeof request.id !== "string") return;
    const symbols = Array.isArray(request.symbols)
      ? request.symbols.filter((value): value is string => typeof value === "string")
      : [];
    window.postMessage(
      { type: HALAL_RESPONSE, id: request.id, ok: true, value: resultFactory(symbols) },
      window.location.origin,
    );
  };
  window.addEventListener("message", listener);
  cleanups.push(() => window.removeEventListener("message", listener));
}

afterEach(() => {
  while (cleanups.length) cleanups.pop()?.();
});

describe("HalalStockApi", () => {
  it("normalizes, caches, and emits checked symbols", async () => {
    const api = new HalalStockApi();
    const updates: HalalStockResult[][] = [];
    const unsubscribe = api.subscribe((results) => updates.push(results));
    bridge((symbols) => symbols.map((symbol) => result(symbol, "halal")));

    const results = await api.check([" nse:tcs ", "TCS", "bad symbol!"]);

    expect(results).toEqual([result("TCS", "halal")]);
    expect(api.getCached("tcs")).toEqual(result("TCS", "halal"));
    expect(updates).toHaveLength(1);
    expect(updates[0]?.[0]?.symbol).toBe("TCS");

    unsubscribe();
    api.dispose();
  });

  it("throws when a single symbol is invalid", async () => {
    const api = new HalalStockApi();
    await expect(api.get("bad symbol!")).rejects.toThrow("required");
    api.dispose();
  });
});
