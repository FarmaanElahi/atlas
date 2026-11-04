import { PageBridgeClient } from "../bridge/page-bridge";
import { normalizeHalalSymbol } from "./parser";
import { HALAL_REQUEST, HALAL_RESPONSE, HALAL_RPC_TIMEOUT_MS } from "./protocol";
import type { HalalStockResult, HalalStockState } from "./types";

/** MAIN-world API for checking a stock against Zamzam Capital's Shariah data. */
export class HalalStockApi {
  private readonly bridge = new PageBridgeClient({
    requestType: HALAL_REQUEST,
    responseType: HALAL_RESPONSE,
    idPrefix: "atlas-halal",
    timeoutMs: HALAL_RPC_TIMEOUT_MS,
  });

  private readonly cache = new Map<string, HalalStockResult>();
  private readonly listeners = new Set<(results: HalalStockResult[]) => void>();
  private checkedAt: number | null = null;

  async check(symbols: readonly string[]): Promise<HalalStockResult[]> {
    const normalized: string[] = [];
    const seen = new Set<string>();
    for (const value of symbols) {
      const symbol = normalizeHalalSymbol(typeof value === "string" ? value : String(value));
      if (!symbol || seen.has(symbol)) continue;
      seen.add(symbol);
      normalized.push(symbol);
    }
    if (!normalized.length) return [];

    const results = await this.bridge.request<HalalStockResult[]>({ symbols: normalized });
    for (const result of results) {
      this.cache.set(result.symbol, result);
      this.checkedAt = result.checkedAt;
    }
    this.emit(results);
    return results;
  }

  async get(symbol: string): Promise<HalalStockResult> {
    const normalized = normalizeHalalSymbol(symbol);
    if (!normalized) throw new Error("A stock symbol is required.");

    const [result] = await this.check([normalized]);
    if (!result) throw new Error(`No halal status was returned for ${normalized}.`);
    return result;
  }

  getCached(symbol: string): HalalStockResult | null {
    const normalized = normalizeHalalSymbol(symbol);
    return normalized ? (this.cache.get(normalized) ?? null) : null;
  }

  getState(): HalalStockState {
    return {
      results: Object.fromEntries(this.cache),
      checkedAt: this.checkedAt,
    };
  }

  /** Subscribe to results emitted after each check. Returns an unsubscribe function. */
  subscribe(listener: (results: HalalStockResult[]) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  dispose(): void {
    this.bridge.dispose();
    this.listeners.clear();
    this.cache.clear();
  }

  private emit(results: HalalStockResult[]): void {
    const copy = results.map((result) => ({ ...result }));
    for (const listener of this.listeners) {
      try {
        listener(copy);
      } catch (error) {
        console.warn("[atlas:halal] listener failed", error);
      }
    }
  }
}
