import { PageBridgeClient } from "../bridge/page-bridge";
import { normalizePlatformSymbol } from "../platform-symbols/platform-symbols";
import { istTodayKey, parseEarningsCalendar } from "./calendar";
import {
  EARNINGS_CHANGED,
  EARNINGS_REQUEST,
  EARNINGS_RESPONSE,
  EARNINGS_RPC_TIMEOUT_MS,
  isEarningsChanged,
} from "./protocol";
import type { EarningsCalendar, EarningsEvent, EarningsState, PlatformSymbol } from "./types";

function emptyState(): EarningsState {
  return {
    status: "starting",
    market: "NSE",
    events: [],
    fetchedAt: null,
    stale: false,
    loading: false,
    error: null,
  };
}

/**
 * Main-world client for the NSE earnings calendar.
 *
 * The page never fetches NSE. This API reads from the background bridge, keeps
 * the last good calendar, and accepts cache updates pushed after an alarm
 * refresh. It is installed before the chart is ready because it does not need
 * the host datafeed.
 */
export class EarningsApi {
  readonly version = 1 as const;
  readonly market = "NSE" as const;
  readonly ready: Promise<"ready" | "unavailable">;

  private readonly bridge = new PageBridgeClient({
    requestType: EARNINGS_REQUEST,
    responseType: EARNINGS_RESPONSE,
    idPrefix: "atlas-earnings",
    timeoutMs: EARNINGS_RPC_TIMEOUT_MS,
  });
  private readonly listeners = new Set<(state: EarningsState) => void>();
  private state = emptyState();
  private refreshPromise: Promise<EarningsState> | null = null;
  private readyResolve!: (status: "ready" | "unavailable") => void;
  private readySettled = false;

  constructor() {
    this.ready = new Promise((resolve) => {
      this.readyResolve = resolve;
    });

    this.bridge.subscribe(EARNINGS_CHANGED, (event) => {
      if (!isEarningsChanged(event)) return;

      const calendar = parseEarningsCalendar(event.calendar);
      if (!calendar) return;

      this.applyCalendar(calendar, this.refreshPromise !== null);
    });

    void this.refresh();
  }

  get status(): EarningsState["status"] {
    return this.state.status;
  }

  getState(): EarningsState {
    return { ...this.state, events: this.state.events.slice() };
  }

  getEvents(): EarningsEvent[] {
    return this.state.events.slice();
  }

  getEventsForDay(dateKey: string): EarningsEvent[] {
    const key = dateKey.trim();
    if (!key) return [];
    return this.state.events.filter((event) => event.dateKey === key);
  }

  getBySymbol(symbol: PlatformSymbol): EarningsEvent[] {
    const normalized = normalizePlatformSymbol(symbol);
    if (!normalized.exchange || !normalized.tradingSymbol) return [];

    return this.state.events.filter(
      (event) =>
        event.exchange === normalized.exchange && event.tradingSymbol === normalized.tradingSymbol,
    );
  }

  getNextEvent(symbol: PlatformSymbol, fromDateKey?: string): EarningsEvent | null {
    const minDateKey = fromDateKey?.trim() || istTodayKey();
    const events = this.getBySymbol(symbol)
      .filter((event) => event.dateKey >= minDateKey)
      .sort((a, b) => {
        if (a.dateKey !== b.dateKey) return a.dateKey < b.dateKey ? -1 : 1;
        return a.tradingSymbol.localeCompare(b.tradingSymbol);
      });

    return events[0] ?? null;
  }

  subscribe(listener: (state: EarningsState) => void): () => void {
    this.listeners.add(listener);

    queueMicrotask(() => {
      if (!this.listeners.has(listener)) return;
      try {
        this.emitTo(listener);
      } catch (error) {
        console.warn("[atlas:earnings] listener failed", error);
      }
    });

    return () => {
      this.listeners.delete(listener);
    };
  }

  refresh(options: { force?: boolean } = {}): Promise<EarningsState> {
    if (this.refreshPromise) return this.refreshPromise;

    this.state = { ...this.state, loading: true, error: null };
    this.emit();

    this.refreshPromise = this.bridge
      .request<unknown>({ force: options.force === true }, { timeoutMs: EARNINGS_RPC_TIMEOUT_MS })
      .then((value) => {
        this.refreshPromise = null;
        const calendar = parseEarningsCalendar(value);
        if (!calendar) throw new Error("The earnings calendar response was malformed.");

        this.applyCalendar(calendar);
        return this.getState();
      })
      .catch((error: unknown) => {
        this.refreshPromise = null;
        this.applyError(error instanceof Error ? error.message : String(error));
        return this.getState();
      })
      .finally(() => {
        this.refreshPromise = null;
      });

    return this.refreshPromise;
  }

  /** Test and page teardown; normal consumers never need this. */
  dispose(): void {
    this.bridge.dispose();
    this.listeners.clear();
  }

  private applyCalendar(calendar: EarningsCalendar, loading = false): void {
    this.state = {
      ...this.state,
      status: "ready",
      events: calendar.events,
      fetchedAt: calendar.fetchedAt,
      stale: calendar.stale === true,
      loading,
      error: null,
    };
    this.emit();
    this.resolveReady("ready");
  }

  private applyError(message: string): void {
    const hasEvents = this.state.events.length > 0;
    const status = hasEvents ? "ready" : "unavailable";

    this.state = {
      ...this.state,
      status,
      stale: hasEvents ? true : this.state.stale,
      loading: false,
      error: message,
    };
    this.emit();
    this.resolveReady(status);
  }

  private resolveReady(status: "ready" | "unavailable"): void {
    if (this.readySettled) return;
    this.readySettled = true;
    this.readyResolve(status);
  }

  private emit(): void {
    for (const listener of this.listeners) {
      try {
        this.emitTo(listener);
      } catch (error) {
        console.warn("[atlas:earnings] listener failed", error);
      }
    }
  }

  private emitTo(listener: (state: EarningsState) => void): void {
    listener(this.getState());
  }
}
