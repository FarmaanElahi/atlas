import { PageBridgeClient } from "../bridge/page-bridge";
import {
  isStorageChanged,
  STORAGE_CHANGED,
  STORAGE_REQUEST,
  STORAGE_RESPONSE,
  type StorageArea,
  type StorageChanges,
  type StorageMigrationReport,
  type StorageOperation,
} from "./protocol";

/**
 * Main-world client for the chrome.storage bridge.
 *
 * The MAIN world cannot access extension APIs, so requests are forwarded to the
 * isolated content script through window.postMessage.
 */
export class StorageApi {
  private readonly bridge = new PageBridgeClient({
    requestType: STORAGE_REQUEST,
    responseType: STORAGE_RESPONSE,
    idPrefix: "atlas-storage",
  });
  private readonly listeners = new Set<(changes: StorageChanges) => void>();

  constructor() {
    this.bridge.subscribe(STORAGE_CHANGED, (event) => {
      if (!isStorageChanged(event)) return;

      for (const listener of this.listeners) {
        try {
          listener(event.changes);
        } catch (error) {
          console.warn("[atlas:storage] change listener failed", error);
        }
      }
    });
  }

  subscribe(listener: (changes: StorageChanges) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  async get<T>(key: string, options: StorageOptions = {}): Promise<T | null> {
    return this.bridge.request<T | null>({
      op: "get",
      key,
      area: options.area,
    } satisfies StoragePayload);
  }

  async set<T>(key: string, value: T, options: StorageOptions = {}): Promise<void> {
    await this.bridge.request({
      op: "set",
      key,
      value,
      area: options.area,
    } satisfies StoragePayload);
  }

  async remove(key: string, options: StorageOptions = {}): Promise<void> {
    await this.bridge.request({ op: "remove", key, area: options.area } satisfies StoragePayload);
  }

  /**
   * One-click move of every sync key and the indicator scripts into local.
   * Temporary: removed once every device has migrated.
   */
  async migrate(): Promise<StorageMigrationReport> {
    return this.bridge.request<StorageMigrationReport>({ op: "migrate" } satisfies StoragePayload);
  }

  dispose(): void {
    this.bridge.dispose();
    this.listeners.clear();
  }
}

export interface StorageOptions {
  /**
   * Defaults to `local` after the one-click migration, `sync` before it. The
   * bridge resolves the default from the migration marker.
   */
  area?: StorageArea;
}

interface StoragePayload extends Record<string, unknown> {
  op: StorageOperation;
  key?: string;
  area?: StorageArea;
  value?: unknown;
}
