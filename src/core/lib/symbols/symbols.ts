import type { ChartWidget, Datafeed } from "../../../../types/chart";
import { onChartWidget } from "../../patch/tradingview";

export interface ResolvedSymbol {
  symbol: string;
  name: string;
  ticker: string;
  description: string;
  logoUrl: string | null;
  resolved: boolean;
}

/** Host datafeed proxy exposed at `window.atlasSymbols`. */
export class Symbols {
  private readonly datafeed: Promise<Datafeed | null>;

  constructor() {
    this.datafeed = new Promise((resolve) => {
      onChartWidget((widget) => {
        resolve(readDatafeed(widget));
      });
    });
  }

  async resolve(symbol: string): Promise<ResolvedSymbol> {
    const datafeed = await this.datafeed;
    if (!datafeed) return this.fallback(symbol);

    return new Promise((resolve) => {
      try {
        datafeed.resolveSymbol(
          symbol,
          (info) => resolve(mapSymbol(symbol, info) ?? this.fallback(symbol)),
          () => resolve(this.fallback(symbol)),
        );
      } catch (error) {
        console.warn("[atlas:symbols] resolveSymbol failed", error);
        resolve(this.fallback(symbol));
      }
    });
  }

  async resolveMany(symbols: string[]): Promise<ResolvedSymbol[]> {
    return Promise.all(symbols.map((symbol) => this.resolve(symbol)));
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

function readDatafeed(widget: ChartWidget): Datafeed | null {
  return widget._options?.datafeed ?? widget.options?.datafeed ?? widget.datafeed ?? null;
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
