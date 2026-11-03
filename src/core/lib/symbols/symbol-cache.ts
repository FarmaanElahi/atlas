import { SvelteMap } from "svelte/reactivity";
import type { SymbolInfo } from "@atlas/types/chart";
import type { SymbolsApi } from "./symbols";

/**
 * Shared resolved-symbol cache.
 *
 * Duplicate rows and remounts reuse the same SymbolInfo. Concurrent lookups
 * for one symbol share a single host request.
 */
export class SymbolCache {
  private readonly values = new SvelteMap<string, SymbolInfo | null>();
  private readonly pending = new Map<string, Promise<SymbolInfo | null>>();

  constructor(private readonly api: SymbolsApi) {}

  get(symbol: string): SymbolInfo | null {
    const key = this.key(symbol);
    if (!this.values.has(key)) return null;
    return this.values.get(key) ?? null;
  }

  resolve(symbol: string): Promise<SymbolInfo | null> {
    const key = this.key(symbol);
    if (this.values.has(key)) return Promise.resolve(this.values.get(key) ?? null);

    const inFlight = this.pending.get(key);
    if (inFlight) return inFlight;

    const request = this.api
      .resolve(symbol)
      .then((info) => {
        this.values.set(key, info);
        return info;
      })
      .catch(() => {
        // A failed resolution is still a completed outcome. Cache it so rows
        // keep the raw symbol instead of retrying and changing after mount.
        this.values.set(key, null);
        return null;
      })
      .finally(() => {
        this.pending.delete(key);
      });

    this.pending.set(key, request);
    return request;
  }

  private key(symbol: string): string {
    // Host list events can change only the display casing of a symbol. Treat
    // those as the same identity so rows keep their resolved info and logo.
    return symbol.trim().toLowerCase();
  }
}

let store: SymbolCache | null = null;
let storeApi: SymbolsApi | null = null;

export function getSymbolCache(api = window.atlasSymbols): SymbolCache | null {
  if (!api) return null;
  if (!store || storeApi !== api) {
    store = new SymbolCache(api);
    storeApi = api;
  }
  return store;
}
