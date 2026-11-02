import type { ResolvedSymbol, SymbolsApi } from "../../../../types/symbols";
import { onChartWidget } from "../../patch/tradingview";

interface Datafeed {
  resolveSymbol(symbol: string, onResolve: (info: any) => void, onError: () => void): void;
}

/** Host datafeed proxy exposed at `window.atlasSymbols`. */
export class Symbols implements SymbolsApi {
  private readonly datafeed: Promise<Datafeed | null>;

  constructor() {
    this.datafeed = new Promise((resolve) => {
      onChartWidget((widget) => {
        try {
          resolve(readDatafeed(widget));
        } catch (error) {
          console.warn("[atlas:symbols] Could not read the host datafeed", error);
          resolve(null);
        }
      });
    });
  }

  async resolve(symbol: string): Promise<ResolvedSymbol> {
    const [result] = await this.resolveMany([symbol]);
    return result ?? this.fallback(symbol);
  }

  async resolveMany(symbols: string[]): Promise<ResolvedSymbol[]> {
    const keys = symbols.map((symbol) => symbol.trim());
    const unique = [...new Set(keys.filter((key) => key.length > 0))];
    const byKey = new Map<string, ResolvedSymbol>();

    if (unique.length) await this.resolveBatch(unique, byKey);

    return symbols.map((symbol, index) => {
      const hit = byKey.get(keys[index] ?? "");
      return hit ? { ...hit, symbol } : this.fallback(symbol);
    });
  }

  private async resolveBatch(
    symbols: string[],
    results: Map<string, ResolvedSymbol>,
  ): Promise<void> {
    const datafeed = await this.datafeed;

    if (!datafeed) {
      for (const symbol of symbols) results.set(symbol, this.fallback(symbol));
      return;
    }

    const fallback = (symbol: string) => this.fallback(symbol);

    await new Promise<void>((resolveBatch) => {
      let settled = false;
      const pending = new Set(symbols);

      const finish = (): void => {
        if (settled) return;
        settled = true;
        resolveBatch();
      };

      const record = (symbol: string, value: ResolvedSymbol): void => {
        if (settled || !pending.has(symbol)) return;
        pending.delete(symbol);
        results.set(symbol, value);
        if (pending.size === 0) finish();
      };

      // Issue every resolve in one tick; the host's resolveSymbol batches them.
      // The host owns caching; this class is only a thin batch proxy.
      // The host contract requires one callback per symbol; a missing callback leaves the batch pending.
      for (const symbol of symbols) {
        try {
          datafeed.resolveSymbol(
            symbol,
            (info: any) => {
              const mapped = mapSymbol(symbol, info);
              record(symbol, mapped ?? fallback(symbol));
            },
            () => record(symbol, fallback(symbol)),
          );
        } catch (error) {
          console.warn("[atlas:symbols] resolveSymbol failed", error);
          record(symbol, fallback(symbol));
        }
      }
    });
  }

  private fallback(symbol: string): ResolvedSymbol {
    return {
      symbol,
      name: symbol,
      ticker: symbol,
      description: "",
      logoUrl: null,
      resolved: false,
    };
  }
}

function readDatafeed(widget: any): Datafeed | null {
  const candidates = [widget?._options?.datafeed, widget?.options?.datafeed, widget?.datafeed];

  for (const candidate of candidates) {
    if (candidate && typeof candidate.resolveSymbol === "function") return candidate;
  }

  return null;
}

function mapSymbol(symbol: string, info: any): ResolvedSymbol | null {
  if (!info || typeof info !== "object") return null;

  const record = info as Record<string, unknown>;
  const name = stringField(record, "name") ?? symbol;
  const ticker = stringField(record, "ticker") ?? name;
  const description = stringField(record, "description") ?? "";

  return {
    symbol,
    name,
    ticker,
    description,
    logoUrl: logoUrlFrom(record),
    resolved: true,
  };
}

function stringField(record: Record<string, unknown>, key: string): string | null {
  const value = record[key];
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function logoUrlFrom(record: Record<string, unknown>): string | null {
  const value = record.logo_urls;
  if (Array.isArray(value)) {
    for (const item of value) {
      if (typeof item === "string" && item.trim()) return item.trim();
    }
    return null;
  }

  return typeof value === "string" && value.trim() ? value.trim() : null;
}
