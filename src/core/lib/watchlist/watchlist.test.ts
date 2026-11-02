import { describe, expect, it, vi } from "vitest";

import { WatchList } from "./watchlist";

function createHost() {
  const lists: Record<string, { title: string; symbols: string[] }> = {
    default: {
      title: "Watchlist",
      symbols: ["NSE:RELIANCE", "###Index", "NSE:NIFTY 50"],
    },
    red: { title: "red", symbols: ["NSE:TCS"] },
  };
  return {
    lists,
    getAllLists: vi.fn(() => lists),
    getActiveListId: vi.fn(() => "default"),
    getList: vi.fn((id: string) => lists[id]?.symbols ?? null),
    setActiveList: vi.fn(),
  };
}

describe("Watchlist", () => {
  it("reads host lists through one collection", async () => {
    const host = createHost();
    const watchlist = new WatchList({ watchList: async () => host } as any);

    const lists = await watchlist.getAllLists();

    expect(Object.keys(lists)).toEqual(["default", "red"]);
    expect(lists.default?.title).toBe("Watchlist");
    expect(lists.red?.title).toBe("red");
  });

  it("reads symbols for a host list", async () => {
    const host = createHost();
    const watchlist = new WatchList({ watchList: async () => host } as any);

    const normal = await watchlist.getList("default");
    const red = await watchlist.getList("red");

    expect(normal).toEqual(["NSE:RELIANCE", "###Index", "NSE:NIFTY 50"]);
    expect(red).toEqual(["NSE:TCS"]);
  });

  it("reads the host active list id", async () => {
    const host = createHost();
    const watchlist = new WatchList({ watchList: async () => host } as any);

    expect(await watchlist.getActiveListId()).toBe("default");
  });

  it("does not substitute the first list when the host active id is outside the map", async () => {
    const host = createHost();
    host.getActiveListId.mockReturnValue("hot");
    const watchlist = new WatchList({ watchList: async () => host } as any);

    const activeId = await watchlist.getActiveListId();
    expect(activeId).toBe("hot");
    expect(await watchlist.getList("hot")).toBeNull();
  });

  it("returns null for an unknown list", async () => {
    const host = createHost();
    const watchlist = new WatchList({ watchList: async () => host } as any);

    expect(await watchlist.getList("missing")).toBeNull();
  });

  it("normalizes numeric host map keys to strings", async () => {
    const host = createHost();
    host.getAllLists.mockReturnValue({
      123: { id: 123, title: "Numeric", symbols: [] },
    } as any);
    const watchlist = new WatchList({ watchList: async () => host } as any);

    const lists = await watchlist.getAllLists();
    expect(lists["123"]?.title).toBe("Numeric");
  });

  it("switches the host active list", async () => {
    const host = createHost();
    const watchlist = new WatchList({ watchList: async () => host } as any);

    await watchlist.setActiveList("red");

    expect(host.setActiveList).toHaveBeenCalledWith("red");
  });

  it("returns the host's empty symbol array as-is", async () => {
    const host = createHost();
    host.getList.mockReturnValue([]);
    const watchlist = new WatchList({ watchList: async () => host } as any);

    expect(await watchlist.getList("missing")).toEqual([]);
  });
});
