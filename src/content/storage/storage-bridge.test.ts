import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STORAGE_REQUEST, type StorageRequest } from "@atlas/core/lib/storage/protocol";
import { StorageApi } from "@atlas/core/lib/storage/storage";
import { handleStorageRequest, installStorageBridge } from "./storage-bridge";

const values = new Map<string, unknown>();
const sync = {
  get: vi.fn(async (key: string) => ({ [key]: values.get(key) })),
  set: vi.fn(async (items: Record<string, unknown>) => {
    for (const [key, value] of Object.entries(items)) values.set(key, value);
  }),
  remove: vi.fn(async (key: string) => {
    values.delete(key);
  }),
};

let cleanupBridge: (() => void) | undefined;

function request(op: StorageRequest["op"], key: string, value?: unknown): StorageRequest {
  return { type: STORAGE_REQUEST, id: "request-1", op, key, value };
}

beforeEach(() => {
  values.clear();
  sync.get.mockClear();
  sync.set.mockClear();
  sync.remove.mockClear();
  vi.stubGlobal("chrome", { storage: { sync } });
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
