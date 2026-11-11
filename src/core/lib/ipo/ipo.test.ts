import { afterEach, describe, expect, it, vi } from "vitest";
import { IpoApi } from "./ipo";
import { IPO_REQUEST, IPO_RESPONSE } from "./protocol";
import type { IpoSnapshot } from "./types";

const cleanups: Array<() => void> = [];

function storage(initial: Record<string, unknown> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    get: vi.fn(async (key: string) => values.get(key) ?? null),
    set: vi.fn(async (key: string, value: unknown) => {
      values.set(key, value);
    }),
  };
}

function bridge(snapshot: IpoSnapshot) {
  const listener = (event: MessageEvent) => {
    const data: unknown = event.data;
    if (typeof data !== "object" || data === null) return;
    const request = data as { type?: string; id?: string };
    if (request.type !== IPO_REQUEST || typeof request.id !== "string") return;
    window.postMessage(
      { type: IPO_RESPONSE, id: request.id, ok: true, value: snapshot },
      window.location.origin,
    );
  };
  window.addEventListener("message", listener);
  cleanups.push(() => window.removeEventListener("message", listener));
}

afterEach(() => {
  while (cleanups.length) cleanups.pop()?.();
});

describe("IpoApi", () => {
  it("loads its saved range and refreshes rows", async () => {
    const store = storage({ "atlas.ipo.v1.range": 15 });
    const api = new IpoApi(store as never);
    bridge({ rows: [], fetchedAt: 12, range: 15 });
    await api.ready;

    const result = await api.refresh();

    expect(api.getRange()).toBe(15);
    expect(result).toMatchObject({ status: "ready", range: 15, fetchedAt: 12 });
    api.dispose();
  });

  it("persists a range change", async () => {
    const store = storage();
    const api = new IpoApi(store as never);
    await api.ready;
    await api.setRange(30);

    expect(api.getRange()).toBe(30);
    expect(store.set).toHaveBeenCalledWith("atlas.ipo.v1.range", 30);
    api.dispose();
  });

  it("persists column visibility", async () => {
    const store = storage();
    const api = new IpoApi(store as never);
    await api.ready;
    await api.setColumnVisible("issue", false);

    expect(api.getState().hiddenColumns).toEqual(["issue"]);
    expect(store.set).toHaveBeenCalledWith("atlas.ipo.v1.hiddenColumns", ["issue"]);
    api.dispose();
  });
});
