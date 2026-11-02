import type { SearchSymbolResultItem, SymbolInfo } from "@atlas/types/chart";
import type { SymbolsApi } from "../symbols/symbols";
import type { PlatformSymbol, ResolvedPlatformSymbol } from "../earnings/types";

const EQUITY_SERIES: readonly string[] = ["EQ", "BE", "BZ", "BL", "BT"];

export function normalizePlatformSymbol(symbol: PlatformSymbol): PlatformSymbol {
  return {
    exchange: symbol.exchange.trim().toUpperCase(),
    tradingSymbol: symbol.tradingSymbol.trim().toUpperCase(),
  };
}

function platformKey(symbol: PlatformSymbol): string {
  return `${symbol.exchange}\u0000${symbol.tradingSymbol}`;
}

function logoUrls(row: SearchSymbolResultItem | SymbolInfo): string[] {
  const urls = row.logo_urls;
  return Array.isArray(urls) ? urls.filter((url): url is string => typeof url === "string") : [];
}

function pickExact(rows: readonly SearchSymbolResultItem[], symbol: PlatformSymbol) {
  const candidates = rows.filter((row) => row.exchange === symbol.exchange && row.inst === "EQ");

  for (const series of EQUITY_SERIES) {
    const row = candidates.find((item) => item.symbol === `${symbol.tradingSymbol}-${series}`);
    if (row) return row;
  }

  return null;
}

/**
 * Platform-symbol translation backed by the host datafeed.
 *
 * The earnings feed uses exchange + trading symbol. The host chart and quote
 * feed use opaque host symbol IDs. This API bridges the two with the host's
 * own search and resolve functions; it never downloads an instrument master.
 */
export class PlatformSymbolsApi {
  private readonly forward = new Map<string, ResolvedPlatformSymbol | null>();
  private readonly reverse = new Map<string, PlatformSymbol | null>();
  private readonly inFlight = new Map<string, Promise<ResolvedPlatformSymbol | null>>();

  constructor(private readonly symbols: SymbolsApi) {}

  resolve(symbol: PlatformSymbol): Promise<ResolvedPlatformSymbol | null> {
    const normalized = normalizePlatformSymbol(symbol);
    if (!normalized.exchange || !normalized.tradingSymbol) return Promise.resolve(null);

    const key = platformKey(normalized);
    if (this.forward.has(key)) {
      return Promise.resolve(this.forward.get(key) ?? null);
    }

    const pending = this.inFlight.get(key);
    if (pending) return pending;

    const request = this.lookup(normalized).finally(() => {
      this.inFlight.delete(key);
    });
    this.inFlight.set(key, request);
    return request;
  }

  async toPlatform(hostSymbol: string): Promise<PlatformSymbol | null> {
    const hostKey = hostSymbol.trim();
    if (!hostKey) return null;

    if (this.reverse.has(hostKey)) {
      return this.reverse.get(hostKey) ?? null;
    }

    try {
      const info = await this.symbols.resolve(hostKey);
      const exchange = typeof info.exchange === "string" ? info.exchange : "";
      const tradingSymbol = typeof info.name === "string" ? info.name : "";
      if (!exchange || !tradingSymbol) {
        this.reverse.set(hostKey, null);
        return null;
      }

      const normalized = normalizePlatformSymbol({ exchange, tradingSymbol });
      const resolved: ResolvedPlatformSymbol = {
        ...normalized,
        hostSymbol: hostKey,
        name: info.name,
        description: typeof info.description === "string" ? info.description : "",
        logoUrls: logoUrls(info),
      };

      this.forward.set(platformKey(normalized), resolved);
      this.reverse.set(hostKey, normalized);
      return normalized;
    } catch (error) {
      console.warn("[atlas:platform-symbols] resolve failed", error);
      return null;
    }
  }

  private async lookup(symbol: PlatformSymbol): Promise<ResolvedPlatformSymbol | null> {
    try {
      const rows = await this.symbols.search(symbol.tradingSymbol, symbol.exchange, "EQ");
      const row = pickExact(rows, symbol);
      const hostSymbol = typeof row?.ticker === "string" ? row.ticker : "";
      if (!row || !hostSymbol) {
        this.forward.set(platformKey(symbol), null);
        return null;
      }

      const name =
        typeof row.name === "string" && row.name.trim()
          ? row.name.trim()
          : typeof row.description === "string" && row.description.trim()
            ? row.description.trim()
            : symbol.tradingSymbol;
      const description =
        typeof row.description === "string" && row.description.trim()
          ? row.description.trim()
          : name;
      const resolved: ResolvedPlatformSymbol = {
        exchange: symbol.exchange,
        tradingSymbol: symbol.tradingSymbol,
        hostSymbol,
        name,
        description,
        logoUrls: logoUrls(row),
      };

      this.forward.set(platformKey(symbol), resolved);
      this.reverse.set(hostSymbol, symbol);
      return resolved;
    } catch (error) {
      console.warn("[atlas:platform-symbols] search failed", error);
      return null;
    }
  }
}
