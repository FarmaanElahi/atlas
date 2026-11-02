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

  it("normalizes numeric host ids to strings", async () => {
    const host = createHost();
    (host.lists.default as any).id = 123;
    const watchlist = new Watchlist();
    trigger({ watchList: async () => host });

    expect((await watchlist.getAllLists()).default?.id).toBe("default");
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

  it("resolves a persisted id from onListAdded after create", async () => {
    const host = createHost();
    let listener: ((id: string) => void) | null = null;
    const subscription = {
      subscribe: vi.fn((_context: unknown, callback: (id: string) => void) => {
        listener = callback;
      }),
      unsubscribe: vi.fn(),
    };
    host.onListAdded.mockReturnValue(subscription);
    host.createList.mockImplementation((title: string, listSymbols: string[]) => {
      const provisional = { id: "temp", title, symbols: listSymbols };
      queueMicrotask(() => {
        host.lists.persisted = { id: "persisted", title, symbols: listSymbols };
        listener?.("persisted");
      });
      return provisional;
    });

    const watchlist = new Watchlist();
    trigger({ watchList: async () => host });

    const created = await watchlist.createList("New", ["NSE:TCS"]);

    expect(created?.id).toBe("persisted");
    expect(created?.title).toBe("New");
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
