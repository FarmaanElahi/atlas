import { beforeEach, describe, expect, it, vi } from "vitest";

const chartHook = vi.hoisted(() => ({
  current: null as ((widget: any) => void) | null,
}));

vi.mock("../../patch/tradingview", () => ({
  onChartWidget: (hook: (widget: any) => void) => {
    chartHook.current = hook;
    return () => {};
  },
}));

import { UnsupportedError } from "../unsupported-error";
import { Watchlist } from "./watchlist";

function createHost() {
  const lists: Record<string, { id: string; title: string; symbols: string[] }> = {
    default: {
      id: "default",
      title: "Watchlist",
      symbols: ["NSE:RELIANCE", "###Index", "NSE:NIFTY 50"],
    },
    red: { id: "red", title: "red", symbols: ["NSE:TCS"] },
  };
  const subscription = { subscribe: vi.fn(), unsubscribe: vi.fn() };

  return {
    subscription,
    lists,
    getAllLists: vi.fn(() => lists),
    getActiveListId: vi.fn(() => "default"),
    getList: vi.fn((id: string) => lists[id]?.symbols ?? null),
    setActiveList: vi.fn(),
    updateList: vi.fn(),
    createList: vi.fn((title: string, listSymbols: string[]) => {
      lists.created = { id: "created", title, symbols: listSymbols };
      return lists.created;
    }),
    renameList: vi.fn(),
    deleteList: vi.fn(),
    saveList: vi.fn(() => true),
    onListChanged: vi.fn(() => subscription),
    onActiveListChanged: vi.fn(() => subscription),
    onListAdded: vi.fn(() => subscription),
    onListRemoved: vi.fn(() => subscription),
    onListRenamed: vi.fn(() => subscription),
  };
}

function trigger(widget: any): void {
  chartHook.current?.(widget);
}

describe("Watchlist", () => {
  beforeEach(() => {
    chartHook.current = null;
  });

  it("falls back to onChartReady when chartReady rejects", async () => {
    const host = createHost();
    const watchlist = new Watchlist();
    trigger({
      chartReady: () => Promise.reject(new Error("no chart")),
      onChartReady: (callback: () => void) => callback(),
      watchList: async () => host,
    });

    expect((await watchlist.getAllLists()).default?.title).toBe("Watchlist");
  });

  it("reads host lists through one collection and marks colored lists", async () => {
    const host = createHost();
    const watchlist = new Watchlist();
    trigger({ watchList: async () => host });

    const lists = await watchlist.getAllLists();

    expect(Object.keys(lists)).toEqual(["default", "red"]);
    expect(lists.default?.title).toBe("Watchlist");
    expect(lists.default?.kind).toBe("host");
    expect(lists.default?.color).toBeUndefined();
    expect(lists.red?.title).toBe("Red");
    expect(lists.red?.color).toBe("Red");
  });

  it("reads symbols for a host list, colored or not", async () => {
    const host = createHost();
    const watchlist = new Watchlist();
    trigger({ watchList: async () => host });

    const normal = await watchlist.getList("default");
    const colored = await watchlist.getList("red");

    expect(normal?.symbols).toEqual(["NSE:RELIANCE", "###Index", "NSE:NIFTY 50"]);
    expect(normal?.color).toBeUndefined();
    expect(colored?.symbols).toEqual(["NSE:TCS"]);
    expect(colored?.color).toBe("Red");
  });

  it("uses the active host list when no id is passed", async () => {
    const host = createHost();
    const watchlist = new Watchlist();
    trigger({ watchList: async () => host });

    expect(await watchlist.getActiveListId()).toBe("default");
    const active = await watchlist.getList();
    expect(active?.id).toBe("default");
    expect(active?.symbols).toEqual(["NSE:RELIANCE", "###Index", "NSE:NIFTY 50"]);
  });

  it("reads the page with one host pass", async () => {
    const host = createHost();
    const watchlist = new Watchlist();
    trigger({ watchList: async () => host });

    const data = await watchlist.getPageData();

    expect(host.getAllLists).toHaveBeenCalledTimes(1);
    expect(host.getActiveListId).toHaveBeenCalledTimes(1);
    expect(host.getList).toHaveBeenCalledTimes(1);
    expect(data.activeId).toBe("default");
    expect(data.snapshot?.symbols).toHaveLength(3);
  });

  it("does not substitute the first list when the host active id is outside the map", async () => {
    const host = createHost();
    host.getActiveListId.mockReturnValue("hot");
    const watchlist = new Watchlist();
    trigger({ watchList: async () => host });

    expect(await watchlist.getActiveListId()).toBe("hot");
    const data = await watchlist.getPageData();
    expect(data.activeId).toBe("hot");
    expect(data.snapshot).toBeNull();
  });

  it("returns null for an unknown list", async () => {
    const host = createHost();
    const watchlist = new Watchlist();
    trigger({ watchList: async () => host });

    expect(await watchlist.getList("missing")).toBeNull();
  });

  it("normalizes numeric host map keys to strings", async () => {
    const host = createHost();
    host.getAllLists.mockReturnValue({
      123: { id: 123, title: "Numeric", symbols: [] },
    } as any);
    const watchlist = new Watchlist();
    trigger({ watchList: async () => host });

    const lists = await watchlist.getAllLists();
    expect(lists["123"]?.id).toBe("123");
    expect(lists["123"]?.title).toBe("Numeric");
  });

  it("dedupes combo symbols by raw key before resolution", async () => {
    const host = createHost();
    host.lists.default?.symbols.push("NSE:TCS");
    const watchlist = new Watchlist();
    trigger({ watchList: async () => host });
    (watchlist as any).combos.set("combo", {
      id: "combo",
      title: "Combo",
      memberListIds: ["default", "red"],
    });

    const combo = await watchlist.getList("combo");

    expect(combo?.symbols).toEqual(["NSE:RELIANCE", "NSE:NIFTY 50", "NSE:TCS"]);
    expect(combo?.kind).toBe("combo");

    await watchlist.setActiveList("combo");
    expect(await watchlist.getActiveListId()).toBe("combo");
  });

  it("rejects combo mutations before touching the host", async () => {
    const host = createHost();
    const watchlist = new Watchlist();
    trigger({ watchList: async () => host });
    (watchlist as any).combos.set("combo", {
      id: "combo",
      title: "Combo",
      memberListIds: ["default"],
    });

    await expect(watchlist.updateList("combo", [])).rejects.toBeInstanceOf(UnsupportedError);
    expect(host.updateList).not.toHaveBeenCalled();
  });

  it("switches the host active list and proxies host mutations", async () => {
    const host = createHost();
    const watchlist = new Watchlist();
    trigger({ watchList: async () => host });

    await watchlist.setActiveList("red");
    await watchlist.updateList("default", ["NSE:INFY"]);
    await watchlist.renameList("default", "My list");
    await watchlist.deleteList("red");

    expect(host.setActiveList).toHaveBeenCalledWith("red");
    expect(host.updateList).toHaveBeenCalledWith("default", ["NSE:INFY"]);
    expect(host.renameList).toHaveBeenCalledWith("default", "My list");
    expect(host.deleteList).toHaveBeenCalledWith("red");
  });

  it("wraps created host lists in the list snapshot shape", async () => {
    const host = createHost();
    const watchlist = new Watchlist();
    trigger({ watchList: async () => host });

    const created = await watchlist.createList("Red", ["NSE:TCS"]);

    expect(created).toEqual({
      id: "created",
      title: "Red",
      kind: "host",
      color: "Red",
      symbols: ["NSE:TCS"],
    });
    expect(host.createList).toHaveBeenCalledWith("Red", ["NSE:TCS"], undefined);
  });

  it("reconciles a visible provisional id after the host re-keys", async () => {
    const host = createHost();
    const listeners: Array<() => void> = [];
    const subscription = {
      subscribe: vi.fn((_context: unknown, callback: () => void) => {
        listeners.push(callback);
      }),
      unsubscribe: vi.fn(),
    };
    host.onListAdded.mockReturnValue(subscription);
    host.createList.mockImplementation((title: string, listSymbols: string[]) => {
      host.lists.temp = { id: "temp", title, symbols: listSymbols };
      return host.lists.temp;
    });

    const watchlist = new Watchlist();
    trigger({ watchList: async () => host });

    const created = await watchlist.createList("New", ["NSE:TCS"]);
    expect(created?.id).toBe("temp");

    delete host.lists.temp;
    host.lists.persisted = { id: "persisted", title: "New", symbols: ["NSE:TCS"] };
    listeners[0]?.();
    await Promise.resolve();
    await Promise.resolve();

    const fetched = await watchlist.getList("temp");
    expect(fetched?.id).toBe("temp");
    expect(fetched?.symbols).toEqual(["NSE:TCS"]);
    expect(host.getList).toHaveBeenCalledWith("persisted");
  });

  it("ignores an unrelated list addition before the created list is re-keyed", async () => {
    const host = createHost();
    const listeners: Array<() => void> = [];
    const subscription = {
      subscribe: vi.fn((_context: unknown, callback: () => void) => {
        listeners.push(callback);
      }),
      unsubscribe: vi.fn(),
    };
    host.onListAdded.mockReturnValue(subscription);
    host.createList.mockImplementation((title: string, listSymbols: string[]) => {
      host.lists.temp = { id: "temp", title, symbols: listSymbols };
      return host.lists.temp;
    });

    const watchlist = new Watchlist();
    trigger({ watchList: async () => host });

    const created = await watchlist.createList("New", ["NSE:TCS"]);
    expect(created?.id).toBe("temp");

    host.lists.other = { id: "other", title: "Other", symbols: ["NSE:INFY"] };
    listeners[0]?.();
    await Promise.resolve();
    await Promise.resolve();
    expect(host.getList).not.toHaveBeenCalledWith("other");

    delete host.lists.temp;
    host.lists.persisted = { id: "persisted", title: "New", symbols: ["NSE:TCS"] };
    listeners[0]?.();
    await Promise.resolve();
    await Promise.resolve();

    expect((await watchlist.getList("temp"))?.symbols).toEqual(["NSE:TCS"]);
    expect(host.getList).toHaveBeenCalledWith("persisted");
  });

  it("keeps the caller title and symbols when the host returns neither", async () => {
    const host = createHost();
    host.createList.mockReturnValue({ id: "temp" } as any);
    const watchlist = new Watchlist();
    trigger({ watchList: async () => host });

    const created = await watchlist.createList("New", ["NSE:TCS"]);

    expect(created?.title).toBe("New");
    expect(created?.symbols).toEqual(["NSE:TCS"]);
  });

  it("does not subscribe when createList throws", async () => {
    const host = createHost();
    const subscribe = vi.fn();
    host.onListAdded.mockReturnValue({ subscribe, unsubscribe: vi.fn() });
    host.createList.mockImplementation(() => {
      throw new Error("create failed");
    });

    const watchlist = new Watchlist();
    trigger({ watchList: async () => host });

    await expect(watchlist.createList("New", ["NSE:TCS"])).rejects.toThrow("create failed");
    expect(subscribe).not.toHaveBeenCalled();
  });

  it("returns immediately when the host never emits a list-added event", async () => {
    const host = createHost();
    const subscription = { subscribe: vi.fn(), unsubscribe: vi.fn() };
    host.onListAdded.mockReturnValue(subscription);
    host.createList.mockReturnValue({ id: "temp", title: "New", symbols: ["NSE:TCS"] });

    const watchlist = new Watchlist();
    trigger({ watchList: async () => host });

    expect((await watchlist.createList("New", ["NSE:TCS"]))?.id).toBe("temp");
  });

  it("returns null for a missing id when the host returns an empty array", async () => {
    const host = createHost();
    host.getList.mockReturnValue([]);
    const watchlist = new Watchlist();
    trigger({ watchList: async () => host });

    expect(await watchlist.getList("missing")).toBeNull();
  });

  it("keeps Atlas layers unsupported until PR3", async () => {
    const host = createHost();
    const watchlist = new Watchlist();
    trigger({ watchList: async () => host });

    await expect(watchlist.getFavorites()).rejects.toBeInstanceOf(UnsupportedError);
    await expect(watchlist.setSymbolColor("NSE:TCS", "Red")).rejects.toBeInstanceOf(
      UnsupportedError,
    );
    expect(await watchlist.getCombo("missing")).toBeNull();
  });

  it("exposes the native event subscriptions", async () => {
    const host = createHost();
    const watchlist = new Watchlist();
    trigger({ watchList: async () => host });
    await watchlist.getAllLists();

    expect(watchlist.onListChanged()).toBe(host.subscription);
    expect(watchlist.onActiveListChanged()).toBe(host.subscription);
    expect(watchlist.onListRenamed()).toBe(host.subscription);
  });
});
