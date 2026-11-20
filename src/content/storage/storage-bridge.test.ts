import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  isStorageChanged,
  STORAGE_MIGRATION_KEY,
  STORAGE_REQUEST,
  type StorageChanges,
  type StorageRequest,
} from "@atlas/core/lib/storage/protocol";
import { INDICATOR_STORAGE_KEY } from "@atlas/core/lib/indicator/store";
import { StorageApi } from "@atlas/core/lib/storage/storage";
import { handleStorageRequest, installStorageBridge } from "./storage-bridge";

type ChangedListener = (changes: StorageChanges, areaName: string) => void;

const syncValues = new Map<string, unknown>();
const localValues = new Map<string, unknown>();
const changedListeners = new Set<ChangedListener>();

function area(values: Map<string, unknown>) {
  return {
    get: vi.fn(async (key: string | string[] | null) => {
      if (key === null) return Object.fromEntries(values);
      const keys = Array.isArray(key) ? key : [key];
      const result: Record<string, unknown> = {};
      for (const item of keys) {
        if (values.has(item)) result[item] = values.get(item);
      }
      return result;
    }),
    set: vi.fn(async (items: Record<string, unknown>) => {
      for (const [key, value] of Object.entries(items)) values.set(key, value);
    }),
    remove: vi.fn(async (key: string | string[]) => {
      for (const item of Array.isArray(key) ? key : [key]) values.delete(item);
    }),
  };
}

const sync = area(syncValues);
const local = area(localValues);
const onChanged = {
  addListener: vi.fn((listener: ChangedListener) => changedListeners.add(listener)),
  removeListener: vi.fn((listener: ChangedListener) => changedListeners.delete(listener)),
};

let cleanupBridge: (() => void) | undefined;

function request(op: StorageRequest["op"], key?: string, value?: unknown): StorageRequest {
  return { type: STORAGE_REQUEST, id: "request-1", op, key, value };
}

beforeEach(() => {
  syncValues.clear();
  localValues.clear();
  changedListeners.clear();
  window.localStorage.clear();
  for (const store of [sync, local]) {
    store.get.mockClear();
    store.set.mockClear();
    store.remove.mockClear();
  }
  onChanged.addListener.mockClear();
  onChanged.removeListener.mockClear();
  vi.stubGlobal("chrome", { storage: { sync, local, onChanged } });
  cleanupBridge = installStorageBridge();
});

afterEach(() => {
  cleanupBridge?.();
  cleanupBridge = undefined;
  vi.unstubAllGlobals();
});

describe("storage bridge", () => {
  it("returns null for a missing key", async () => {
    await expect(handleStorageRequest(request("get", "atlas.missing"))).resolves.toEqual({
      type: "atlas:storage:response",
      id: "request-1",
      ok: true,
      value: null,
    });
  });

  it("sets, reads, and removes a value", async () => {
    await handleStorageRequest(request("set", "atlas.test", { favorite: true }));
    await expect(handleStorageRequest(request("get", "atlas.test"))).resolves.toMatchObject({
      ok: true,
      value: { favorite: true },
    });

    await handleStorageRequest(request("remove", "atlas.test"));
    await expect(handleStorageRequest(request("get", "atlas.test"))).resolves.toMatchObject({
      ok: true,
      value: null,
    });
  });

  it("round-trips through the MAIN-world API and content-script bridge", async () => {
    const storage = new StorageApi();
    await storage.set("atlas.test", { count: 3 });

    await expect(storage.get("atlas.test")).resolves.toEqual({ count: 3 });
  });

  it("forwards sync changes to the MAIN-world client", async () => {
    const storage = new StorageApi();
    const listener = vi.fn();
    storage.subscribe(listener);
    const changes = { "atlas.test": { oldValue: null, newValue: { count: 4 } } };

    for (const changed of changedListeners) changed(changes, "sync");

    await vi.waitFor(() => {
      expect(listener).toHaveBeenCalledWith(changes);
    });
  });

  it("forwards local changes too", async () => {
    const messages: StorageChanges[] = [];
    const onMessage = (event: MessageEvent) => {
      if (isStorageChanged(event.data)) messages.push(event.data.changes);
    };
    window.addEventListener("message", onMessage);

    for (const changed of changedListeners) {
      changed({ "atlas.test": { newValue: true } }, "local");
    }

    await vi.waitFor(() => {
      expect(messages).toHaveLength(1);
    });
    window.removeEventListener("message", onMessage);
  });

  it("uses local as the default once the migration marker exists", async () => {
    localValues.set(STORAGE_MIGRATION_KEY, {
      version: 1,
      completedAt: 1,
      copied: 0,
      indicators: false,
    });
    cleanupBridge?.();
    cleanupBridge = installStorageBridge();

    await handleStorageRequest(request("set", "atlas.test", "local value"));

    expect(localValues.get("atlas.test")).toBe("local value");
    expect(syncValues.has("atlas.test")).toBe(false);
  });

  it("moves every sync key and the indicator scripts to local", async () => {
    syncValues.set("atlas.watchlist.v1.a", { list: ["x"] });
    syncValues.set("atlas.ipo.v1.range", 30);
    window.localStorage.setItem(INDICATOR_STORAGE_KEY, JSON.stringify([{ id: "i1" }]));

    const response = await handleStorageRequest(request("migrate"));

    expect(response).toMatchObject({
      ok: true,
      value: {
        copied: 2,
        verified: 2,
        removed: 2,
        indicators: true,
        skipped: [],
      },
    });
    expect(localValues.get("atlas.watchlist.v1.a")).toEqual({ list: ["x"] });
    expect(localValues.get("atlas.ipo.v1.range")).toBe(30);
    expect(localValues.get(INDICATOR_STORAGE_KEY)).toEqual([{ id: "i1" }]);
    expect(localValues.get(STORAGE_MIGRATION_KEY)).toMatchObject({ version: 1 });
    expect(syncValues.size).toBe(0);
    expect(window.localStorage.getItem(INDICATOR_STORAGE_KEY)).toBeNull();
  });

  it("keeps sync when a copy fails verification", async () => {
    syncValues.set("atlas.one", 1);
    syncValues.set("atlas.two", 2);
    local.set.mockImplementationOnce(async (items: Record<string, unknown>) => {
      // Simulate one key being dropped by the write.
      const copy = { ...items };
      delete copy["atlas.one"];
      for (const [key, value] of Object.entries(copy)) localValues.set(key, value);
    });

    const response = await handleStorageRequest(request("migrate"));

    expect(response).toMatchObject({ ok: true, value: { skipped: ["atlas.one"] } });
    expect(localValues.has(STORAGE_MIGRATION_KEY)).toBe(false);
    expect(syncValues.size).toBe(2);
  });

  it("removes the native change listener on cleanup", () => {
    cleanupBridge?.();
    cleanupBridge = undefined;

    expect(onChanged.removeListener).toHaveBeenCalledTimes(1);
    expect(changedListeners.size).toBe(0);
  });

  it("returns a storage failure as an error response", async () => {
    sync.set.mockRejectedValueOnce(new Error("storage unavailable"));

    await expect(handleStorageRequest(request("set", "atlas.test", true))).resolves.toEqual({
      type: "atlas:storage:response",
      id: "request-1",
      ok: false,
      error: "storage unavailable",
    });
  });
});
