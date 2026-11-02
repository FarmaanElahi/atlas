import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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
  const symbols: Record<string, string[]> = {
    default: ["NSE:RELIANCE", "###Index", "NSE:NIFTY 50"],
    red: ["NSE:TCS"],
  };
  const subscription = { subscribe: vi.fn(), unsubscribe: vi.fn() };

  return {
    subscription,
    getAllLists: vi.fn(() => ({
      default: { id: "default", title: "Watchlist", symbols: symbols.default },
      red: { id: "red", title: "red", symbols: symbols.red },
    })),
    getActiveListId: vi.fn(() => "default"),
    getList: vi.fn((id: string) => symbols[id] ?? null),
    setActiveList: vi.fn(),
    updateList: vi.fn(),
    createList: vi.fn((title: string, listSymbols: string[]) => ({
      id: "created",
      title,
      symbols: listSymbols,
    })),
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

  afterEach(() => {
    delete window.atlasSymbols;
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
    expect((await watchlist.getList())?.id).toBe("default");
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
