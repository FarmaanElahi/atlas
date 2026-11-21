import { afterEach, describe, expect, it, vi } from "vitest";
import {
  isStorageRequest,
  STORAGE_CHANGED,
  STORAGE_RESPONSE,
  type StorageRequest,
  type StorageResponse,
} from "./protocol";
import { StorageApi } from "./storage";

const cleanups: Array<() => void> = [];

function bridge(
  handler: (request: StorageRequest) => StorageResponse | Promise<StorageResponse>,
): void {
  const listener = (event: MessageEvent) => {
    if (!isStorageRequest(event.data)) return;

    void Promise.resolve(handler(event.data)).then((response) => {
      window.postMessage(response, window.location.origin);
    });
  };

  window.addEventListener("message", listener);
  cleanups.push(() => window.removeEventListener("message", listener));
}

afterEach(() => {
  while (cleanups.length) cleanups.pop()?.();
  vi.restoreAllMocks();
});

describe("StorageApi", () => {
  it("reads a value from the bridge", async () => {
    bridge((request) => ({
      type: STORAGE_RESPONSE,
      id: request.id,
      ok: true,
      value: { enabled: true },
    }));

    const storage = new StorageApi();
    await expect(storage.get("atlas.test")).resolves.toEqual({ enabled: true });
  });

  it("writes a value with the requested key", async () => {
    const requests: StorageRequest[] = [];
    bridge((request) => {
      requests.push(request);
      return { type: STORAGE_RESPONSE, id: request.id, ok: true };
    });

    const storage = new StorageApi();
    await storage.set("atlas.test", { color: "blue" });

    expect(requests[0]).toMatchObject({
      op: "set",
      key: "atlas.test",
      value: { color: "blue" },
    });
  });

  it("removes a key", async () => {
    const requests: StorageRequest[] = [];
    bridge((request) => {
      requests.push(request);
      return { type: STORAGE_RESPONSE, id: request.id, ok: true };
    });

    const storage = new StorageApi();
    await storage.remove("atlas.test");

    expect(requests[0]).toMatchObject({ op: "remove", key: "atlas.test" });
  });

  it("rejects when the bridge reports an error", async () => {
    bridge((request) => ({
      type: STORAGE_RESPONSE,
      id: request.id,
      ok: false,
      error: "quota exceeded",
    }));

    const storage = new StorageApi();
    await expect(storage.set("atlas.test", "value")).rejects.toThrow("quota exceeded");
  });

  it("notifies subscribers of storage changes until they unsubscribe", async () => {
    const storage = new StorageApi();
    const listener = vi.fn();
    const unsubscribe = storage.subscribe(listener);
    const changes = { "atlas.test": { oldValue: null, newValue: { count: 1 } } };

    window.postMessage({ type: STORAGE_CHANGED, area: "local", changes }, window.location.origin);
    await vi.waitFor(() => {
      expect(listener).toHaveBeenCalledWith(changes);
    });

    unsubscribe();
    window.postMessage(
      {
        type: STORAGE_CHANGED,
        area: "local",
        changes: { "atlas.test": { newValue: { count: 2 } } },
      },
      window.location.origin,
    );
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(listener).toHaveBeenCalledTimes(1);
  });
});
