import {
  isStorageChanged,
  isStorageResponse,
  STORAGE_REQUEST,
  type StorageChanges,
  type StorageOperation,
  type StorageRequest,
} from "./protocol";

interface PendingRequest {
  resolve: (value: unknown) => void;
  reject: (reason: Error) => void;
}

/**
 * Main-world client for the chrome.storage.sync bridge.
 *
 * The MAIN world cannot access extension APIs, so requests are forwarded to the
 * isolated content script through window.postMessage.
 */
export class StorageApi {
  private readonly pending = new Map<string, PendingRequest>();
  private readonly listeners = new Set<(changes: StorageChanges) => void>();
  private sequence = 0;

  constructor() {
    window.addEventListener("message", this.onMessage);
  }

  subscribe(listener: (changes: StorageChanges) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  async get<T>(key: string): Promise<T | null> {
    return (await this.send("get", key)) as T | null;
  }

  async set<T>(key: string, value: T): Promise<void> {
    await this.send("set", key, value);
  }

  async remove(key: string): Promise<void> {
    await this.send("remove", key);
  }

  private send(op: StorageOperation, key: string, value?: unknown): Promise<unknown> {
    const id = `atlas-storage-${++this.sequence}`;
    const request: StorageRequest = {
      type: STORAGE_REQUEST,
      id,
      op,
      key,
      value,
    };

    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });

      try {
        window.postMessage(request, window.location.origin);
      } catch (error) {
        this.pending.delete(id);
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  }

  private readonly onMessage = (event: MessageEvent) => {
    if (event.source && event.source !== window) return;

    if (isStorageChanged(event.data)) {
      for (const listener of this.listeners) {
        try {
          listener(event.data.changes);
        } catch (error) {
          console.warn("[atlas:storage] change listener failed", error);
        }
      }
      return;
    }

    if (!isStorageResponse(event.data)) return;
    const response = event.data;

    const pending = this.pending.get(response.id);
    if (!pending) return;

    this.pending.delete(response.id);
    if (response.ok) {
      pending.resolve(response.value);
    } else {
      pending.reject(new Error(response.error));
    }
  };
}
