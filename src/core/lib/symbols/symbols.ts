import type { ResolvedSymbol } from "../../../../types/symbols";
import { onChartWidget } from "../../patch/tradingview";
import { UnsupportedError } from "../unsupported-error";

export class Symbols {
  private readonly ready: Promise<void>;
  private readonly markReady: () => void;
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

    if (unique.length) await this.resolveBatch(unique, results);

    return normalized.map((symbol) => results.get(symbol) ?? this.fallback(symbol));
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
      // The host owns any caching; this class is only a thin batch proxy.
      for (const symbol of symbols) {
        try {
          datafeed.resolveSymbol(
            symbol,
            (info: any) => record(symbol, mapSymbol(symbol, info)),
            () => record(symbol, fallback(symbol)),
          );
        } catch (error) {
          console.warn("[atlas:symbols] resolveSymbol failed", error);
          record(symbol, fallback(symbol));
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
