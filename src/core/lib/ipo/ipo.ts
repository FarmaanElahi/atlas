import { PageBridgeClient } from "../bridge/page-bridge";
import type { StorageApi } from "../storage/storage";
import {
  IPO_DEFAULT_RANGE,
  IPO_RANGE_KEY,
  IPO_REQUEST,
  IPO_RESPONSE,
  IPO_RPC_TIMEOUT_MS,
  isIpoRange,
  type IpoRange,
} from "./protocol";
import type { IpoSnapshot, IpoState } from "./types";

function emptyState(range: IpoRange = IPO_DEFAULT_RANGE): IpoState {
  return {
    status: "idle",
    range,
    rows: [],
    fetchedAt: null,
    error: null,
  };
}

function cloneState(state: IpoState): IpoState {
  return {
    ...state,
    rows: state.rows.map((row) => ({ ...row })),
  };
}

/** MAIN-world API for the TradingView IPO scanner. */
export class IpoApi {
  readonly ready: Promise<void>;

  private readonly bridge = new PageBridgeClient({
    requestType: IPO_REQUEST,
    responseType: IPO_RESPONSE,
    idPrefix: "atlas-ipo",
    timeoutMs: IPO_RPC_TIMEOUT_MS,
  });
  private readonly listeners = new Set<(state: IpoState) => void>();
  private state = emptyState();
  private refreshPromise: Promise<IpoState> | null = null;

  constructor(private readonly storage: StorageApi) {
    this.ready = this.loadRange();
  }

  getState(): IpoState {
    return cloneState(this.state);
  }

  getRange(): IpoRange {
    return this.state.range;
  }

  subscribe(listener: (state: IpoState) => void): () => void {
    this.listeners.add(listener);
    queueMicrotask(() => {
      if (!this.listeners.has(listener)) return;
      try {
        listener(this.getState());
      } catch (error) {
        console.warn("[atlas:ipo] listener failed", error);
      }
    });

    return () => {
      this.listeners.delete(listener);
    };
  }

  async setRange(range: IpoRange): Promise<void> {
    if (!isIpoRange(range) || range === this.state.range) return;
    await this.ready;
    this.state = { ...this.state, range };
    await this.storage.set(IPO_RANGE_KEY, range);
    this.emit();
  }

  async refresh(): Promise<IpoState> {
    await this.ready;
    if (this.refreshPromise) return this.refreshPromise;

    const requestedRange = this.state.range;
    this.state = { ...this.state, status: "loading", error: null };
    this.emit();

    this.refreshPromise = this.bridge
      .request<IpoSnapshot>({ range: requestedRange })
      .then((snapshot) => {
        if (snapshot.range !== this.state.range) return this.getState();
        this.state = {
          ...this.state,
          status: "ready",
          rows: snapshot.rows.map((row) => ({ ...row })),
          fetchedAt: snapshot.fetchedAt,
          error: null,
        };
        this.emit();
        return this.getState();
      })
      .catch((error: unknown) => {
        this.state = {
          ...this.state,
          status: "error",
          error: error instanceof Error ? error.message : String(error),
        };
        this.emit();
        return this.getState();
      })
      .finally(() => {
        this.refreshPromise = null;
      });

    return this.refreshPromise;
  }

  dispose(): void {
    this.bridge.dispose();
    this.listeners.clear();
  }

  private async loadRange(): Promise<void> {
    try {
      const saved = await this.storage.get<unknown>(IPO_RANGE_KEY);
      if (isIpoRange(saved)) this.state = { ...this.state, range: saved };
    } catch (error) {
      console.warn("[atlas:ipo] could not load range", error);
    }
  }

  private emit(): void {
    const state = this.getState();
    for (const listener of this.listeners) {
      try {
        listener(state);
      } catch (error) {
        console.warn("[atlas:ipo] listener failed", error);
      }
    }
  }
}
