import { afterEach, describe, expect, it, vi } from "vitest";
import type { StorageChanges } from "@atlas/core/lib/storage/protocol";
import type { StorageApi } from "@atlas/core/lib/storage/storage";
import type { ListSummary } from "@atlas/core/lib/watchlist/watchlist";
import type { WatchList } from "@atlas/core/lib/watchlist/watchlist";
import { ChartInkApi } from "./chartink";
import {
  CHARTINK_ACTIVE_SCAN_KEY,
  CHARTINK_REQUEST,
  CHARTINK_RESPONSE,
  CHARTINK_SCANS_KEY,
  CHARTINK_SHORTCUT_GROUPS_KEY,
  CHARTINK_SHOW_ONLY_HALAL_KEY,
  chartInkBindingsKey,
} from "./protocol";
import type { ChartInkSnapshot, ExternalScan } from "./types";

const cleanups: Array<() => void> = [];

function createStorage(initial: Record<string, unknown> = {}) {
  const values = new Map(Object.entries(initial));
  const listeners = new Set<(changes: StorageChanges) => void>();

  const storage = {
    get: vi.fn(async (key: string) => values.get(key) ?? null),
    set: vi.fn(async (key: string, value: unknown) => {
      const oldValue = values.get(key);
      values.set(key, value);
      const changes: StorageChanges = { [key]: { oldValue, newValue: value } };
      for (const listener of listeners) listener(changes);
    }),
    remove: vi.fn(async (key: string) => {
      values.delete(key);
    }),
    subscribe: vi.fn((listener: (changes: StorageChanges) => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }),
  } as unknown as StorageApi;

  return { storage, values };
}

function snapshot(overrides: Partial<ChartInkSnapshot> = {}): ChartInkSnapshot {
  return {
    externalId: "11512180",
    slug: "committedbuying-201",
    name: "CommittedBuyinG",
    columns: [{ key: "close", label: "Close", kind: "number" }],
    rows: [
      {
        key: "nse:DIXON",
        platform: { exchange: "NSE", tradingSymbol: "DIXON" },
        tradingSymbol: "DIXON",
        company: "Dixon Technologies Ltd",
        values: { close: 12319 },
      },
    ],
    fetchedAt: 100,
    ...overrides,
  };
}

function bridge(
  reply: (request: { id: string; url: string }) =>
    | {
        ok: true;
        value: ChartInkSnapshot;
      }
    | { ok: false; error: string },
) {
  const listener = (event: MessageEvent) => {
    const data: unknown = event.data;
    if (typeof data !== "object" || data === null) return;
    const request = data as { type?: string; id?: string; url?: string };
    if (request.type !== CHARTINK_REQUEST || typeof request.id !== "string") return;

    const result = reply({ id: request.id, url: request.url ?? "" });
    window.postMessage(
      { type: CHARTINK_RESPONSE, id: request.id, ...result },
      window.location.origin,
    );
  };

  window.addEventListener("message", listener);
  cleanups.push(() => window.removeEventListener("message", listener));
}

function savedScan(overrides: Partial<ExternalScan> = {}): ExternalScan {
  return {
    id: "scan-1",
    type: "chartink",
    name: "Committed buying",
    url: "https://chartink.com/screener/committedbuying-201",
    externalId: "11512180",
    slug: "committedbuying-201",
    hiddenColumns: [],
    columnWidths: {},
    ...overrides,
  };
}

function fakeWatchlist(initial: Record<string, string[]> = {}) {
  const lists: Record<string, string[]> = {
    a: [],
    b: [],
    c: [],
    d: [],
    ...initial,
  };
  const summaries = (): Record<string, ListSummary> =>
    Object.fromEntries(
      Object.entries(lists).map(([id, symbols]) => [
        id,
        { id, title: `List ${id.toUpperCase()}`, kind: "host" as const, symbols: [...symbols] },
      ]),
    );

  const watchlist = {
    getAllLists: vi.fn(async () => summaries()),
    getList: vi.fn(async (id: string) => lists[id] ?? null),
    addSymbolToList: vi.fn(async (id: string, symbol: string) => {
      if (!lists[id]) throw new Error("missing");
      if (lists[id].includes(symbol)) return false;
      lists[id].push(symbol);
      return true;
    }),
    removeSymbolFromList: vi.fn(async (id: string, symbol: string) => {
      if (!lists[id]?.includes(symbol)) return false;
      lists[id] = lists[id].filter((item) => item !== symbol);
      return true;
    }),
  } as unknown as WatchList;

  return { watchlist, lists };
}

afterEach(() => {
  while (cleanups.length) cleanups.pop()?.();
  delete window.atlasWatchlist;
  vi.restoreAllMocks();
});

describe("ChartInkApi", () => {
  it("loads saved scans and the last active scan", async () => {
    const { storage } = createStorage({
      [CHARTINK_SCANS_KEY]: [savedScan()],
      [CHARTINK_ACTIVE_SCAN_KEY]: "scan-1",
    });
    const api = new ChartInkApi(storage, "tv.dhan.co");
    await api.ready;

    expect(api.getScans()).toEqual([savedScan()]);
    expect(api.getActiveScan()).toMatchObject({ id: "scan-1" });
    api.dispose();
  });

  it("defaults the halal filter to off and persists changes", async () => {
    const { storage, values } = createStorage();
    const api = new ChartInkApi(storage, "tv.dhan.co");
    await api.ready;

    expect(api.getState().showOnlyHalal).toBe(false);

    await api.setShowOnlyHalal(true);
    expect(api.getState().showOnlyHalal).toBe(true);
    expect(values.get(CHARTINK_SHOW_ONLY_HALAL_KEY)).toBe(true);

    await api.setShowOnlyHalal(false);
    expect(api.getState().showOnlyHalal).toBe(false);
    expect(values.get(CHARTINK_SHOW_ONLY_HALAL_KEY)).toBe(false);
    api.dispose();
  });

  it("loads a persisted halal filter", async () => {
    const { storage } = createStorage({ [CHARTINK_SHOW_ONLY_HALAL_KEY]: true });
    const api = new ChartInkApi(storage, "tv.dhan.co");
    await api.ready;

    expect(api.getState().showOnlyHalal).toBe(true);
    api.dispose();
  });

  it("validates and saves a new scan, then exposes its snapshot", async () => {
    bridge(() => ({ ok: true, value: snapshot() }));
    const { storage, values } = createStorage();
    const api = new ChartInkApi(storage, "tv.dhan.co");
    await api.ready;

    const scan = await api.addScan({
      name: "Committed buying",
      url: "https://chartink.com/screener/committedbuying-201?x=1",
    });

    expect(scan).toMatchObject({
      type: "chartink",
      name: "Committed buying",
      url: "https://chartink.com/screener/committedbuying-201",
      externalId: "11512180",
    });
    expect(values.get(CHARTINK_SCANS_KEY)).toEqual([scan]);
    expect(values.get(CHARTINK_ACTIVE_SCAN_KEY)).toBe(scan.id);
    expect(api.getState()).toMatchObject({
      activeScanId: scan.id,
      status: "ready",
      updatedAt: 100,
    });
    expect(api.getState().rows).toHaveLength(1);
    api.dispose();
  });

  it("rejects a duplicate external scan", async () => {
    bridge(() => ({ ok: true, value: snapshot() }));
    const { storage } = createStorage({ [CHARTINK_SCANS_KEY]: [savedScan()] });
    const api = new ChartInkApi(storage, "tv.dhan.co");
    await api.ready;

    await expect(
      api.addScan({
        name: "Another name",
        url: "https://chartink.com/screener/committedbuying-201",
      }),
    ).rejects.toThrow("already saved");

    api.dispose();
  });

  it("keeps the last rows when a refresh fails", async () => {
    let fail = false;
    bridge(() => (fail ? { ok: false, error: "network down" } : { ok: true, value: snapshot() }));
    const { storage } = createStorage({
      [CHARTINK_SCANS_KEY]: [savedScan()],
      [CHARTINK_ACTIVE_SCAN_KEY]: "scan-1",
    });
    const api = new ChartInkApi(storage, "tv.dhan.co");
    await api.ready;

    await api.refresh();
    expect(api.getState().rows).toHaveLength(1);

    fail = true;
    await api.refresh();
    expect(api.getState()).toMatchObject({ status: "error", error: "network down" });
    expect(api.getState().rows).toHaveLength(1);
    api.dispose();
  });

  it("saves groups globally and bindings for the current host", async () => {
    const { storage, values } = createStorage();
    const api = new ChartInkApi(storage, "tv.dhan.co");
    await api.ready;

    await api.saveShortcutConfiguration([{ id: "g1", keys: [1, 2, 3] }], {
      "1": "a",
      "2": "b",
      "3": "c",
    });

    expect(values.get(CHARTINK_SHORTCUT_GROUPS_KEY)).toEqual([{ id: "g1", keys: [1, 2, 3] }]);
    expect(values.get(chartInkBindingsKey("tv.dhan.co"))).toEqual({
      "1": "a",
      "2": "b",
      "3": "c",
    });
    api.dispose();
  });

  it("persists column widths on the active scan", async () => {
    const { storage, values } = createStorage({
      [CHARTINK_SCANS_KEY]: [savedScan()],
      [CHARTINK_ACTIVE_SCAN_KEY]: "scan-1",
    });
    const api = new ChartInkApi(storage, "tv.dhan.co");
    await api.ready;

    await api.setColumnWidths({ symbol: 180, close: 90, invalid: 0 });

    expect(api.getActiveScan()?.columnWidths).toEqual({ symbol: 180, close: 90 });
    expect(values.get(CHARTINK_SCANS_KEY)).toEqual([
      savedScan({ columnWidths: { symbol: 180, close: 90 } }),
    ]);
    api.dispose();
  });

  it("loads global groups without another host's bindings", async () => {
    const { storage } = createStorage({
      [CHARTINK_SHORTCUT_GROUPS_KEY]: [{ id: "g1", keys: [1] }],
      [chartInkBindingsKey("tv.dhan.co")]: { "1": "a" },
    });
    const api = new ChartInkApi(storage, "other.broker.test");
    await api.ready;

    expect(api.getShortcutGroups()).toEqual([{ id: "g1", keys: [1] }]);
    expect(api.getShortcutBindings()).toEqual({});
    api.dispose();
  });

  it("moves a symbol within its group and removes it on a repeat press", async () => {
    const { storage } = createStorage({
      [CHARTINK_SHORTCUT_GROUPS_KEY]: [{ id: "g1", keys: [1, 2, 3] }],
      [chartInkBindingsKey("tv.dhan.co")]: { "1": "a", "2": "b", "3": "c" },
    });
    const { watchlist, lists } = fakeWatchlist({ a: ["HOST:APOLLO"], b: ["HOST:OTHER"] });
    window.atlasWatchlist = watchlist;
    const api = new ChartInkApi(storage, "tv.dhan.co");
    await api.ready;

    await expect(api.toggleShortcut(2, "HOST:APOLLO")).resolves.toMatchObject({
      action: "moved",
      listId: "b",
      fromListTitle: "List A",
    });
    expect(lists.a).toEqual([]);
    expect(lists.b).toEqual(["HOST:OTHER", "HOST:APOLLO"]);

    await expect(api.toggleShortcut(2, "HOST:APOLLO")).resolves.toMatchObject({
      action: "removed",
      listId: "b",
    });
    expect(lists.b).toEqual(["HOST:OTHER"]);
    api.dispose();
  });

  it("normalizes a symbol that is in multiple member lists and leaves other groups alone", async () => {
    const { storage } = createStorage({
      [CHARTINK_SHORTCUT_GROUPS_KEY]: [
        { id: "g1", keys: [1, 2] },
        { id: "g2", keys: [3] },
      ],
      [chartInkBindingsKey("tv.dhan.co")]: { "1": "a", "2": "b", "3": "c" },
    });
    const { watchlist, lists } = fakeWatchlist({
      a: ["HOST:APOLLO"],
      b: ["HOST:APOLLO"],
      c: ["HOST:APOLLO"],
    });
    window.atlasWatchlist = watchlist;
    const api = new ChartInkApi(storage, "tv.dhan.co");
    await api.ready;

    await expect(api.toggleShortcut(2, "HOST:APOLLO")).resolves.toMatchObject({
      action: "moved",
      listId: "b",
    });
    expect(lists.a).toEqual([]);
    expect(lists.b).toEqual(["HOST:APOLLO"]);
    expect(lists.c).toEqual(["HOST:APOLLO"]);
    api.dispose();
  });

  it("does nothing for an unmapped key", async () => {
    const { storage } = createStorage();
    const api = new ChartInkApi(storage, "tv.dhan.co");
    await api.ready;

    await expect(api.toggleShortcut(1, "HOST:APOLLO")).resolves.toEqual({
      action: "not-configured",
      key: 1,
    });
    api.dispose();
  });
});
