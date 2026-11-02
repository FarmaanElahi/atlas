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
  return {
    lists,
    getAllLists: vi.fn(() => lists),
    getActiveListId: vi.fn(() => "default"),
    getList: vi.fn((id: string) => lists[id]?.symbols ?? null),
    setActiveList: vi.fn(),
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

  it("reads host lists through one collection", async () => {
    const host = createHost();
    const watchlist = new Watchlist();
    trigger({ watchList: async () => host });

    const lists = await watchlist.getAllLists();

    expect(Object.keys(lists)).toEqual(["default", "red"]);
    expect(lists.default?.title).toBe("Watchlist");
    expect(lists.red?.title).toBe("red");
  });

  it("reads symbols for a host list", async () => {
    const host = createHost();
    const watchlist = new Watchlist();
    trigger({ watchList: async () => host });

    const normal = await watchlist.getList("default");
    const red = await watchlist.getList("red");

    expect(normal?.symbols).toEqual(["NSE:RELIANCE", "###Index", "NSE:NIFTY 50"]);
    expect(red?.symbols).toEqual(["NSE:TCS"]);
  });

  it("uses the host active list when no id is passed", async () => {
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

  it("switches the host active list", async () => {
    const host = createHost();
    const watchlist = new Watchlist();
    trigger({ watchList: async () => host });

    await watchlist.setActiveList("red");

    expect(host.setActiveList).toHaveBeenCalledWith("red");
  });

  it("returns null for a missing id when the host returns an empty array", async () => {
    const host = createHost();
    host.getList.mockReturnValue([]);
    const watchlist = new Watchlist();
    trigger({ watchList: async () => host });

    expect(await watchlist.getList("missing")).toBeNull();
  });
});
