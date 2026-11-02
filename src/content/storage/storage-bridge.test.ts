import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  isStorageChanged,
  STORAGE_REQUEST,
  type StorageChanges,
  type StorageRequest,
} from "@atlas/core/lib/storage/protocol";
import { StorageApi } from "@atlas/core/lib/storage/storage";
import { handleStorageRequest, installStorageBridge } from "./storage-bridge";

type ChangedListener = (changes: StorageChanges, areaName: string) => void;

const values = new Map<string, unknown>();
const changedListeners = new Set<ChangedListener>();
const sync = {
  get: vi.fn(async (key: string) => ({ [key]: values.get(key) })),
  set: vi.fn(async (items: Record<string, unknown>) => {
    for (const [key, value] of Object.entries(items)) values.set(key, value);
  }),
  remove: vi.fn(async (key: string) => {
    values.delete(key);
  }),
};
const onChanged = {
  addListener: vi.fn((listener: ChangedListener) => changedListeners.add(listener)),
  removeListener: vi.fn((listener: ChangedListener) => changedListeners.delete(listener)),
};

let cleanupBridge: (() => void) | undefined;

function request(op: StorageRequest["op"], key: string, value?: unknown): StorageRequest {
  return { type: STORAGE_REQUEST, id: "request-1", op, key, value };
}

beforeEach(() => {
  values.clear();
  changedListeners.clear();
  sync.get.mockClear();
  sync.set.mockClear();
  sync.remove.mockClear();
  onChanged.addListener.mockClear();
  onChanged.removeListener.mockClear();
  vi.stubGlobal("chrome", { storage: { sync, onChanged } });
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

  it("does not forward local storage changes", () => {
    const messages: StorageChanges[] = [];
    const onMessage = (event: MessageEvent) => {
      if (isStorageChanged(event.data)) messages.push(event.data.changes);
    };
    window.addEventListener("message", onMessage);

    for (const changed of changedListeners) {
      changed({ "atlas.test": { newValue: true } }, "local");
    }

    window.removeEventListener("message", onMessage);
    expect(messages).toHaveLength(0);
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
