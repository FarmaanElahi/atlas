interface PendingRequest {
  resolve: (value: unknown) => void;
  reject: (reason: Error) => void;
  timer?: ReturnType<typeof setTimeout>;
}

export interface PageBridgeOptions {
  requestType: string;
  responseType: string;
  idPrefix: string;
  /** Zero or omitted means no timeout. */
  timeoutMs?: number;
}

export interface PageBridgeResponse {
  type: string;
  id: string;
  ok: boolean;
  value?: unknown;
  error?: string;
}

let requestSequence = 0;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function isPageBridgeResponse(
  value: unknown,
  responseType: string,
): value is PageBridgeResponse {
  return (
    isRecord(value) &&
    value.type === responseType &&
    typeof value.id === "string" &&
    typeof value.ok === "boolean"
  );
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * MAIN-world side of the shared page bridge.
 *
 * The MAIN world cannot use chrome APIs. A request is posted to the isolated
 * content script, which forwards it to the extension context and posts the
 * response back. The same mechanics serve storage, earnings, and later APIs;
 * each feature keeps its own request/response channel.
 */
export class PageBridgeClient {
  private readonly pending = new Map<string, PendingRequest>();
  private readonly listeners = new Map<string, Set<(data: unknown) => void>>();

  constructor(private readonly options: PageBridgeOptions) {
    window.addEventListener("message", this.onMessage);
  }

  request<T>(payload: Record<string, unknown>, options: { timeoutMs?: number } = {}): Promise<T> {
    const id = `${this.options.idPrefix}-${++requestSequence}`;
    const timeoutMs = options.timeoutMs ?? this.options.timeoutMs ?? 0;

    return new Promise<T>((resolve, reject) => {
      let timer: ReturnType<typeof setTimeout> | undefined;

      if (timeoutMs > 0) {
        // One-shot timeout guard: a missing bridge or service worker must not
        // leave a caller pending forever.
        timer = setTimeout(() => {
          this.pending.delete(id);
          reject(new Error(`${this.options.idPrefix} request timed out`));
        }, timeoutMs);
      }

      this.pending.set(id, {
        resolve: (value) => resolve(value as T),
        reject,
        timer,
      });

      try {
        window.postMessage(
          { ...payload, type: this.options.requestType, id },
          window.location.origin,
        );
      } catch (error) {
        const pending = this.pending.get(id);
        if (pending) {
          this.pending.delete(id);
          if (pending.timer) clearTimeout(pending.timer);
        }
        reject(new Error(errorMessage(error)));
      }
    });
  }

  subscribe<T>(type: string, listener: (data: T) => void): () => void {
    let listeners = this.listeners.get(type);
    if (!listeners) {
      listeners = new Set();
      this.listeners.set(type, listeners);
    }

    const entry = (data: unknown) => listener(data as T);
    listeners.add(entry);

    return () => {
      listeners.delete(entry);
      if (listeners.size === 0) this.listeners.delete(type);
    };
  }

  dispose(): void {
    window.removeEventListener("message", this.onMessage);
    this.listeners.clear();

    for (const [id] of this.pending) {
      this.clearPending(id);
    }
  }

  private clearPending(id: string): void {
    const pending = this.pending.get(id);
    if (!pending) return;

    this.pending.delete(id);
    if (pending.timer) clearTimeout(pending.timer);
    pending.reject(new Error(`${this.options.idPrefix} request cancelled`));
  }

  private readonly onMessage = (event: MessageEvent) => {
    if (event.source && event.source !== window) return;

    const data: unknown = event.data;
    if (!isRecord(data) || typeof data.type !== "string") return;

    const listeners = this.listeners.get(data.type);
    if (listeners) {
      for (const listener of listeners) {
        try {
          listener(data);
        } catch (error) {
          console.warn("[atlas:bridge] event listener failed", error);
        }
      }
      return;
    }

    if (!isPageBridgeResponse(data, this.options.responseType)) return;

    const pending = this.pending.get(data.id);
    if (!pending) return;

    this.pending.delete(data.id);
    if (pending.timer) clearTimeout(pending.timer);

    if (data.ok) {
      pending.resolve(data.value);
    } else {
      pending.reject(new Error(data.error ?? "The bridge request failed"));
    }
  };
}
