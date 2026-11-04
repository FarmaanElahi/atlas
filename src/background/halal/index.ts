import {
  HALAL_AGENCY,
  HALAL_LIST_URL,
  HALAL_ROWS_CACHE_KEY,
  HALAL_ROWS_CACHE_MS,
  HALAL_ROWS_CACHE_VERSION,
  HALAL_ROWS_URL,
  HALAL_SCREENER_URL,
} from "@atlas/core/lib/halal/protocol";
import {
  normalizeHalalSymbol,
  parseHalalStockList,
  parseZamzamRowsResponse,
  type ZamzamStatusRecord,
} from "@atlas/core/lib/halal/parser";
import type { HalalStockResult, HalalStockStatus } from "@atlas/core/lib/halal/types";
import { registerBackgroundHandler } from "../utils/router";

const STATUS_TIMEOUT_MS = 20_000;
const LIST_TIMEOUT_MS = 20_000;

interface HalalStorage {
  get(key: string): Promise<Record<string, unknown>>;
  set(values: Record<string, unknown>): Promise<void>;
}

interface RowsCacheRecord {
  version: number;
  fetchedAt: number;
  rows: unknown[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function cacheRecord(value: unknown): RowsCacheRecord | null {
  if (
    !isRecord(value) ||
    value.version !== HALAL_ROWS_CACHE_VERSION ||
    typeof value.fetchedAt !== "number" ||
    !Array.isArray(value.rows)
  ) {
    return null;
  }

  return {
    version: HALAL_ROWS_CACHE_VERSION,
    fetchedAt: value.fetchedAt,
    rows: value.rows,
  };
}

function symbolsFrom(payload: unknown): string[] {
  if (typeof payload !== "object" || payload === null) return [];
  const values = (payload as { symbols?: unknown }).symbols;
  if (!Array.isArray(values)) return [];

  const symbols = new Map<string, string>();
  for (const value of values) {
    if (typeof value !== "string") continue;
    const symbol = normalizeHalalSymbol(value);
    if (symbol) symbols.set(symbol, symbol);
  }
  return [...symbols.values()];
}

function resultFor(
  symbol: string,
  name: string | null,
  status: HalalStockStatus,
  source: string,
  reason: string | null,
  agency: string | null,
): HalalStockResult {
  return {
    symbol,
    name,
    status,
    verified: status === "halal" || status === "non-halal",
    agency,
    source,
    reason,
    checkedAt: Date.now(),
  };
}

function fromRecord(record: ZamzamStatusRecord): HalalStockResult {
  if (record.status === "COMPLIANT") {
    return resultFor(record.symbol, record.name, "halal", HALAL_SCREENER_URL, null, HALAL_AGENCY);
  }
  if (record.status === "NON_COMPLIANT") {
    return resultFor(
      record.symbol,
      record.name,
      "non-halal",
      HALAL_SCREENER_URL,
      null,
      HALAL_AGENCY,
    );
  }
  return resultFor(
    record.symbol,
    record.name,
    "unverified",
    HALAL_SCREENER_URL,
    "No definitive Shariah status was found for this symbol.",
    null,
  );
}

function unknownResult(symbol: string, source: string, reason: string): HalalStockResult {
  return resultFor(symbol, null, "unverified", source, reason, null);
}

export class HalalService {
  private rowsCache: { records: ZamzamStatusRecord[]; fetchedAt: number } | null = null;
  private inFlight: Promise<ZamzamStatusRecord[]> | null = null;
  private readonly storageOverride: HalalStorage | null;

  constructor(storage: HalalStorage | null = null) {
    this.storageOverride = storage;
  }

  private get storage(): HalalStorage | null {
    return this.storageOverride ?? (typeof chrome === "undefined" ? null : chrome.storage.local);
  }

  install(): void {
    registerBackgroundHandler("halal/check", (payload) => this.check(payload));
  }

  async check(payload: unknown): Promise<HalalStockResult[]> {
    const symbols = symbolsFrom(payload);
    if (!symbols.length) return [];

    const cached = await this.readCachedRows();
    if (cached) return this.resultsFor(symbols, cached.records);

    try {
      return this.resultsFor(symbols, await this.refreshRows());
    } catch (error) {
      console.warn("[atlas:halal] Screener lookup failed; using the halal list", error);
      return this.checkHalalList(symbols);
    }
  }

  private resultsFor(symbols: string[], rows: ZamzamStatusRecord[]): HalalStockResult[] {
    const bySymbol = new Map(rows.map((record) => [record.symbol, record]));

    return symbols.map((symbol) => {
      const record = bySymbol.get(symbol);
      return record
        ? fromRecord(record)
        : unknownResult(
            symbol,
            HALAL_SCREENER_URL,
            "No Shariah status found in Zamzam Capital's database.",
          );
    });
  }

  private async readCachedRows(): Promise<{
    records: ZamzamStatusRecord[];
    fetchedAt: number;
  } | null> {
    if (this.rowsCache) {
      this.refreshIfStale(this.rowsCache.fetchedAt);
      return this.rowsCache;
    }

    const stored = await this.readStoredRows();
    if (!stored) return null;

    this.rowsCache = stored;
    this.refreshIfStale(stored.fetchedAt);
    return stored;
  }

  private refreshIfStale(fetchedAt: number): void {
    if (Date.now() - fetchedAt < HALAL_ROWS_CACHE_MS) return;

    void this.refreshRows().catch((error: unknown) => {
      console.warn("[atlas:halal] background refresh failed", error);
    });
  }

  private refreshRows(): Promise<ZamzamStatusRecord[]> {
    if (this.inFlight) return this.inFlight;

    const request = this.fetchRows()
      .then(async ({ records, raw }) => {
        const fetchedAt = Date.now();
        this.rowsCache = { records, fetchedAt };
        await this.writeStoredRows(raw, fetchedAt);
        return records;
      })
      .finally(() => {
        this.inFlight = null;
      });

    this.inFlight = request;
    return request;
  }

  private async fetchRows(): Promise<{ records: ZamzamStatusRecord[]; raw: unknown[] }> {
    const response = await fetch(HALAL_ROWS_URL, {
      cache: "no-store",
      credentials: "omit",
      headers: {
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(STATUS_TIMEOUT_MS),
    });

    if (!response.ok) {
      throw new Error(`Zamzam screener returned HTTP ${response.status}.`);
    }

    const raw: unknown = await response.json();
    if (!Array.isArray(raw)) {
      throw new Error("The Zamzam screener returned an unexpected response.");
    }

    return { records: parseZamzamRowsResponse(raw), raw };
  }

  private async readStoredRows(): Promise<{
    records: ZamzamStatusRecord[];
    fetchedAt: number;
  } | null> {
    if (!this.storage) return null;

    try {
      const stored = await this.storage.get(HALAL_ROWS_CACHE_KEY);
      const record = cacheRecord(stored[HALAL_ROWS_CACHE_KEY]);
      if (!record) return null;

      return {
        records: parseZamzamRowsResponse(record.rows),
        fetchedAt: record.fetchedAt,
      };
    } catch (error) {
      console.warn("[atlas:halal] cache read failed", error);
      return null;
    }
  }

  private async writeStoredRows(rows: unknown[], fetchedAt: number): Promise<void> {
    if (!this.storage) return;

    try {
      await this.storage.set({
        [HALAL_ROWS_CACHE_KEY]: {
          version: HALAL_ROWS_CACHE_VERSION,
          fetchedAt,
          rows,
        } satisfies RowsCacheRecord,
      });
    } catch (error) {
      console.warn("[atlas:halal] cache write failed", error);
    }
  }

  private async checkHalalList(symbols: string[]): Promise<HalalStockResult[]> {
    const response = await fetch(HALAL_LIST_URL, {
      cache: "no-store",
      credentials: "omit",
      headers: {
        Accept: "text/html",
        "Accept-Language": "en-IN,en;q=0.9",
      },
      signal: AbortSignal.timeout(LIST_TIMEOUT_MS),
    });

    if (!response.ok) {
      throw new Error(`Zamzam halal list returned HTTP ${response.status}.`);
    }

    const entries = parseHalalStockList(await response.text());
    const bySymbol = new Map(entries.map((entry) => [entry.symbol, entry]));

    return symbols.map((symbol) => {
      const entry = bySymbol.get(symbol);
      return entry
        ? resultFor(symbol, entry.name, "halal", HALAL_LIST_URL, null, HALAL_AGENCY)
        : unknownResult(
            symbol,
            HALAL_LIST_URL,
            "Not present in Zamzam Capital's halal stock list; no non-halal verification was found.",
          );
    });
  }
}

export const halalService = new HalalService();

export function installHalal(): void {
  halalService.install();
}
