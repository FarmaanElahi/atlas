import type { ChartWidget, Datafeed } from "../../../../types/chart";
import { onChartWidget } from "../../patch/tradingview";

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

  async resolve(symbol: string) {
    const datafeed = await this.datafeed;
    if (!datafeed) return this.fallback(symbol);

    const info = await new Promise<any>((resolve) => {
      try {
        datafeed.resolveSymbol(symbol, resolve, () => resolve(null));
      } catch (error) {
        console.warn("[atlas:symbols] resolveSymbol failed", error);
        resolve(null);
      }
    });

    return mapSymbol(symbol, info) ?? this.fallback(symbol);
  }

  async resolveMany(symbols: string[]) {
    return Promise.all(symbols.map((symbol) => this.resolve(symbol)));
  }

  private fallback(symbol: string) {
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

function mapSymbol(symbol: string, info: any) {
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
