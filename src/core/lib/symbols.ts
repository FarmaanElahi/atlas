import type { ResolvedSymbol } from "../../../types/symbols";
import { onChartWidget } from "../patch/tradingview";
import { UnsupportedError } from "./unsupported-error";

const SUCCESS_TTL = 5 * 60_000;
const FAILURE_TTL = 20_000;

interface CacheEntry {
  value: ResolvedSymbol;
  expiresAt: number;
}

export class Symbols {
  private readonly ready: Promise<void>;
  private readonly markReady: () => void;
  private readonly cache = new Map<string, CacheEntry>();
  private widget: any = null;
  private datafeed: any = null;
  private attaching = false;

  constructor() {
    const ready = deferred();
    this.ready = ready.promise;
    this.markReady = ready.resolve;

    onChartWidget((widget) => {
      this.widget = widget;
      this.attach();
    });
  }

  async resolve(symbol: string): Promise<ResolvedSymbol> {
    const [result] = await this.resolveMany([symbol]);
    return result ?? this.fallback(symbol);
  }

  async resolveMany(symbols: string[]): Promise<ResolvedSymbol[]> {
    const normalized = symbols.map((symbol) => symbol.trim());
    const unique = [...new Set(normalized.filter((symbol) => symbol.length > 0))];
    const results = new Map<string, ResolvedSymbol>();
    const missing: string[] = [];

    for (const symbol of unique) {
      const cached = this.get(symbol);
      if (cached) results.set(symbol, cached);
      else missing.push(symbol);
    }

    if (missing.length) await this.resolveBatch(missing, results);

    return normalized.map((symbol) => results.get(symbol) ?? this.fallback(symbol));
  }

  get(symbol: string): ResolvedSymbol | undefined {
    const normalized = symbol.trim();
    const cached = this.cache.get(normalized);
    if (!cached || cached.expiresAt <= Date.now()) return undefined;
    return cached.value;
  }

  search(query: string): never {
    void query;
    throw new UnsupportedError("Symbol search is not implemented until PR4.");
  }

  private async resolveBatch(
    symbols: string[],
    results: Map<string, ResolvedSymbol>,
  ): Promise<void> {
    await this.ready;

    const datafeed = this.datafeed ?? readDatafeed(this.widget);
    if (datafeed) this.datafeed = datafeed;

    if (!datafeed) {
      for (const symbol of symbols) {
        const value = this.fallback(symbol);
        results.set(symbol, value);
        this.cache.set(symbol, { value, expiresAt: Date.now() + FAILURE_TTL });
      }
      return;
    }

    const cache = this.cache;
    const fallback = (symbol: string) => this.fallback(symbol);

    await new Promise<void>((resolveBatch) => {
      let settled = false;
      const pending = new Set(symbols);

      const finish = (): void => {
        if (settled) return;
        settled = true;
        resolveBatch();
      };

      const record = (symbol: string, value: ResolvedSymbol, ttl: number): void => {
        if (settled || !pending.has(symbol)) return;
        pending.delete(symbol);
        results.set(symbol, value);
        cache.set(symbol, { value, expiresAt: Date.now() + ttl });
        if (pending.size === 0) finish();
      };

      // Issue every resolve in one tick; the host's resolveSymbol batches them.
      for (const symbol of symbols) {
        try {
          datafeed.resolveSymbol(
            symbol,
            (info: any) => record(symbol, mapSymbol(symbol, info), SUCCESS_TTL),
            () => record(symbol, fallback(symbol), FAILURE_TTL),
          );
        } catch (error) {
          console.warn("[atlas:symbols] resolveSymbol failed", error);
          record(symbol, fallback(symbol), FAILURE_TTL);
        }
      }
    });
  }

  private attach(): void {
    if (this.attaching) return;
    this.attaching = true;

    const widget = this.widget;
    const finish = () => {
      this.datafeed = readDatafeed(this.widget) ?? this.datafeed;
      this.markReady();
    };

    if (widget && typeof widget.chartReady === "function") {
      try {
        const ready = widget.chartReady();
        if (ready && typeof ready.then === "function") {
          void ready.then(finish, finish);
          return;
        }
      } catch (error) {
        console.warn("[atlas:symbols] chartReady failed", error);
      }
    }

    if (widget && typeof widget.onChartReady === "function") {
      widget.onChartReady(finish);
      return;
    }

    finish();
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

function readDatafeed(widget: any): any {
  const candidates = [
    widget?._options?.datafeed,
    widget?.options?.datafeed,
    widget?.datafeed,
    (window as any).dhan_tvWidget?._options?.datafeed,
  ];

  for (const candidate of candidates) {
    if (candidate && typeof candidate.resolveSymbol === "function") return candidate;
  }

  return null;
}

function mapSymbol(symbol: string, info: any): ResolvedSymbol {
  const record = info && typeof info === "object" ? (info as Record<string, unknown>) : null;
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

function stringField(record: Record<string, unknown> | null, key: string): string | null {
  if (!record) return null;
  const value = record[key];
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function logoUrlFrom(record: Record<string, unknown> | null): string | null {
  if (!record) return null;

  const value = record.logo_urls;
  if (Array.isArray(value)) {
    for (const item of value) {
      if (typeof item === "string" && item.trim()) return item.trim();
    }
    return null;
  }

  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
