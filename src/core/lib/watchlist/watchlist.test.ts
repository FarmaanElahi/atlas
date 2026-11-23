import { describe, expect, it, vi } from "vitest";
import type { StorageChanges } from "@atlas/core/lib/storage/protocol";
import type {
  ChartWidget,
  HostSubscription,
  HostWatchlist,
  HostWatchlistEntry,
} from "@atlas/types/chart";
import {
  WatchList,
  watchlistStorageKey,
  type ComboDefinition,
  type WatchlistStorage,
} from "./watchlist";

const COMBOS_KEY = watchlistStorageKey("combos");
const FAVORITES_KEY = watchlistStorageKey("favorites");
const LAST_COLOR_KEY = watchlistStorageKey("lastColor");
const SETTINGS_KEY = watchlistStorageKey("settings");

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
    subscribe: vi.fn((listener: (changes: StorageChanges) => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }),
  } as unknown as WatchlistStorage;

  return { storage, values };
}

function createDelegate<TArgs extends unknown[]>() {
  const entries = new Set<{ object: unknown; member: (...args: TArgs) => void }>();
  const subscription: HostSubscription<TArgs> = {
    subscribe: vi.fn((object: unknown, member: (...args: TArgs) => void) => {
      entries.add({ object, member });
    }),
    unsubscribe: vi.fn((object: unknown, member: (...args: TArgs) => void) => {
      for (const entry of entries) {
        if (entry.object === object && entry.member === member) entries.delete(entry);
      }
    }),
  };

  return {
    subscription,
    entries,
    fire: (...args: TArgs) => {
      for (const entry of [...entries]) entry.member(...args);
    },
  };
}

function createHost() {
  const lists: Record<string, HostWatchlistEntry> = {
    default: {
      id: "default",
      title: "Watchlist",
      symbols: ["NSE:RELIANCE", "###Index", "NSE:NIFTY 50"],
    },
    red: { id: "red", title: "red", symbols: ["NSE:TCS"] },
  };
  let active = "default";
  let created = 0;

  const events = {
    listChanged: createDelegate<[id: string]>(),
    activeListChanged: createDelegate<[]>(),
    added: createDelegate<[id: string, symbols: string[]]>(),
    removed: createDelegate<[id: string]>(),
    renamed: createDelegate<[id: string, oldTitle: string, newTitle: string]>(),
  };

  const host = {
    getAllLists: vi.fn((): Record<string, HostWatchlistEntry> | null => lists),
    getActiveListId: vi.fn((): string | null => active),
    getList: vi.fn((id: string): string[] | null => lists[id]?.symbols ?? null),
    setActiveList: vi.fn((id: string): void => {
      active = id;
      events.activeListChanged.fire();
    }),
    createList: vi.fn(
      (title = "Untitled", symbols: string[] = [], listId?: string): HostWatchlistEntry | null => {
        const entry: HostWatchlistEntry = {
          id: listId ?? `created-${++created}`,
          title,
          symbols: [...symbols],
        };
        lists[entry.id] = entry;
        events.added.fire(entry.id, [...symbols]);
        return entry;
      },
    ),
    updateList: vi.fn((id: string, symbols: string[]): void => {
      const entry = lists[id];
      if (!entry) return;
      entry.symbols = [...symbols];
      events.listChanged.fire(id);
    }),
    renameList: vi.fn((id: string, title: string): void => {
      const entry = lists[id];
      if (!entry) return;
      const oldTitle = entry.title ?? "";
      entry.title = title;
      events.renamed.fire(id, oldTitle, title);
    }),
    deleteList: vi.fn((id: string): void => {
      if (!lists[id]) return;
      delete lists[id];
      events.removed.fire(id);
    }),
    saveList: vi.fn((entry: { id: string; title: string; symbols: string[] }): boolean => {
      const exists = !!lists[entry.id];
      lists[entry.id] = { ...entry, symbols: [...entry.symbols] };
      if (exists) events.listChanged.fire(entry.id);
      else events.added.fire(entry.id, [...entry.symbols]);
      return !exists;
    }),
    onListChanged: vi.fn(() => events.listChanged.subscription),
    onActiveListChanged: vi.fn(() => events.activeListChanged.subscription),
    onListAdded: vi.fn(() => events.added.subscription),
    onListRemoved: vi.fn(() => events.removed.subscription),
    onListRenamed: vi.fn(() => events.renamed.subscription),
  } satisfies HostWatchlist;

  return { host, lists, events };
}

function createWatchlist(initialStorage: Record<string, unknown> = {}) {
  const { host, lists, events } = createHost();
  const { storage, values } = createStorage(initialStorage);
  const widget = { watchList: async () => host } as unknown as ChartWidget;

  return {
    watchlist: new WatchList(widget, storage),
    host,
    lists,
    events,
    storage,
    values,
  };
}

function comboStorage(combo: ComboDefinition): Record<string, unknown> {
  return { [COMBOS_KEY]: { [combo.id]: combo } };
}

describe("Watchlist", () => {
  it("reads host lists through one collection and marks colored lists", async () => {
    const { watchlist } = createWatchlist();

    const lists = await watchlist.getAllLists();

    expect(Object.keys(lists)).toEqual(["default", "red"]);
    expect(lists.default).toMatchObject({
      id: "default",
      title: "Watchlist",
      kind: "host",
      count: 2,
    });
    expect(lists.red).toMatchObject({
      id: "red",
      title: "red",
      kind: "host",
      color: "Red",
      count: 1,
    });
  });

  it("reads symbols for a host list", async () => {
    const { watchlist } = createWatchlist();

    await expect(watchlist.getList("default")).resolves.toEqual([
      "NSE:RELIANCE",
      "###Index",
      "NSE:NIFTY 50",
    ]);
    await expect(watchlist.getList("red")).resolves.toEqual(["NSE:TCS"]);
  });

  it("reads the host active list id", async () => {
    const { watchlist } = createWatchlist();

    expect(await watchlist.getActiveListId()).toBe("default");
  });

  it("does not substitute the first list when the host active id is outside the map", async () => {
    const { watchlist, host } = createWatchlist();
    host.getActiveListId.mockReturnValue("hot");

    const activeId = await watchlist.getActiveListId();
    expect(activeId).toBe("hot");
    expect(await watchlist.getList("hot")).toBeNull();
  });

  it("returns null for an unknown host list", async () => {
    const { watchlist } = createWatchlist();

    expect(await watchlist.getList("missing")).toBeNull();
  });

  it("normalizes numeric host map keys to strings", async () => {
    const { watchlist, host } = createWatchlist();
    host.getAllLists.mockReturnValue({
      123: { id: "123", title: "Numeric", symbols: [] },
    });

    const lists = await watchlist.getAllLists();
    expect(lists["123"]?.title).toBe("Numeric");
  });

  it("switches the host active list", async () => {
    const { watchlist, host } = createWatchlist();

    await watchlist.setActiveList("red");

    expect(host.setActiveList).toHaveBeenCalledWith("red");
    expect(await watchlist.getActiveListId()).toBe("red");
  });

  it("returns the host's empty symbol array as-is", async () => {
    const { watchlist, host } = createWatchlist();
    host.getList.mockReturnValue([]);

    expect(await watchlist.getList("missing")).toEqual([]);
  });

  it("includes combos in the unified list collection", async () => {
    const combo = { id: "c1", title: "Combo", memberListIds: ["default", "red"] };
    const { watchlist } = createWatchlist(comboStorage(combo));

    const lists = await watchlist.getAllLists();

    expect(lists.c1).toMatchObject({
      id: "c1",
      title: "Combo",
      kind: "combo",
      memberListIds: ["default", "red"],
      count: 3,
    });
  });

  it("computes a flat deduplicated union for combo symbols", async () => {
    const combo = { id: "c1", title: "Combo", memberListIds: ["default", "red"] };
    const { watchlist, lists } = createWatchlist(comboStorage(combo));
    lists.red!.symbols = ["NSE:TCS", "NSE:RELIANCE"];

    await expect(watchlist.getList("c1")).resolves.toEqual([
      "NSE:RELIANCE",
      "NSE:NIFTY 50",
      "NSE:TCS",
    ]);
  });

  it("keeps combo selection session-local and restores the host list on reload", async () => {
    const combo = { id: "c1", title: "Combo", memberListIds: ["default", "red"] };
    const { watchlist, host } = createWatchlist(comboStorage(combo));

    await watchlist.setActiveList("c1");
    expect(await watchlist.getActiveListId()).toBe("c1");
    expect(host.setActiveList).not.toHaveBeenCalled();

    const { watchlist: reloaded } = createWatchlist(comboStorage(combo));
    expect(await reloaded.getActiveListId()).toBe("default");
  });

  it("creates, updates, and deletes combo definitions in storage", async () => {
    const { watchlist, values } = createWatchlist();

    const combo = await watchlist.createCombo("Momentum", ["default", "red"]);
    expect(combo.memberListIds).toEqual(["default", "red"]);
    expect(values.get(COMBOS_KEY)).toMatchObject({
      [combo.id]: { id: combo.id, title: "Momentum", memberListIds: ["default", "red"] },
    });

    await watchlist.updateCombo(combo.id, {
      title: "Momentum 2",
      memberListIds: ["red"],
    });
    await expect(watchlist.getCombo(combo.id)).resolves.toMatchObject({
      title: "Momentum 2",
      memberListIds: ["red"],
    });

    await watchlist.deleteCombo(combo.id);
    await expect(watchlist.getCombo(combo.id)).resolves.toBeNull();
  });

  it("rejects unknown host members in a combo", async () => {
    const { watchlist } = createWatchlist();

    await expect(watchlist.createCombo("Broken", ["missing"])).rejects.toThrow(
      "Unknown host list: missing",
    );
  });

  it("reads and writes favorite list ids without duplicates", async () => {
    const { watchlist, values } = createWatchlist({
      [FAVORITES_KEY]: ["red", "default", "red"],
    });

    await expect(watchlist.getFavorites()).resolves.toEqual(["red", "default"]);

    await watchlist.setFavorites(["c1", "c1", "red"]);
    expect(values.get(FAVORITES_KEY)).toEqual(["c1", "red"]);
  });

  it("stores the last used color preference", async () => {
    const { watchlist, values } = createWatchlist({ [LAST_COLOR_KEY]: "Blue" });

    await expect(watchlist.getLastColor()).resolves.toBe("Blue");

    await watchlist.setLastColor("Cyan");
    expect(values.get(LAST_COLOR_KEY)).toBe("Cyan");
    await expect(watchlist.getLastColor()).resolves.toBe("Cyan");
  });

  it("notifies favorites and combo subscribers of storage changes", async () => {
    const { watchlist, events } = createWatchlist();
    const favoriteChanges: string[][] = [];
    const comboChanges: Record<string, ComboDefinition>[] = [];
    const stopFavorites = watchlist.onFavoritesChanged((ids) => favoriteChanges.push(ids));
    const stopCombos = watchlist.onCombosChanged((combos) => comboChanges.push(combos));

    await watchlist.setFavorites(["default"]);
    const combo = await watchlist.createCombo("Momentum", ["default"]);
    events.listChanged.fire("default");

    expect(favoriteChanges).toEqual([["default"]]);
    expect(comboChanges.at(-1)?.[combo.id]?.title).toBe("Momentum");

    stopFavorites();
    stopCombos();
    await watchlist.setFavorites(["red"]);
    expect(favoriteChanges).toHaveLength(1);
  });

  it("adds and removes symbols on the active host list", async () => {
    const { watchlist, lists } = createWatchlist();

    await expect(watchlist.addSymbol("NSE:NEW")).resolves.toBe(true);
    expect(lists.default?.symbols).toEqual(["NSE:RELIANCE", "###Index", "NSE:NIFTY 50", "NSE:NEW"]);
    await expect(watchlist.addSymbol("NSE:NEW")).resolves.toBe(false);

    await expect(watchlist.removeSymbol("NSE:NEW")).resolves.toBe(true);
    expect(lists.default?.symbols).not.toContain("NSE:NEW");
    await expect(watchlist.removeSymbol("NSE:NEW")).resolves.toBe(false);
  });

  it("adds a symbol to a specific host list", async () => {
    const { watchlist, lists } = createWatchlist();

    await expect(watchlist.addSymbolToList("red", "NSE:TCS")).resolves.toBe(false);
    await expect(watchlist.addSymbolToList("red", "NSE:NEW")).resolves.toBe(true);
    expect(lists.red?.symbols).toEqual(["NSE:TCS", "NSE:NEW"]);

    await expect(watchlist.addSymbolToList("missing", "NSE:NEW")).resolves.toBe(false);
  });

  it("adds to a colored list through the one-color rule", async () => {
    const { watchlist, lists } = createWatchlist();
    await watchlist.setSymbolColor("NSE:SBIN", "Green");

    await expect(watchlist.addSymbolToList("created-1", "NSE:TCS")).resolves.toBe(true);
    expect(lists.red?.symbols).toEqual([]);
    expect(lists["created-1"]?.symbols).toEqual(["NSE:SBIN", "NSE:TCS"]);
  });

  it("removes a symbol from a specific host list", async () => {
    const { watchlist, lists } = createWatchlist();

    await expect(watchlist.removeSymbolFromList("red", "NSE:TCS")).resolves.toBe(true);
    expect(lists.red?.symbols).toEqual([]);
    await expect(watchlist.removeSymbolFromList("red", "NSE:TCS")).resolves.toBe(false);
    await expect(watchlist.removeSymbolFromList("missing", "NSE:TCS")).resolves.toBe(false);
  });

  it("matches host symbol casing when removing a symbol", async () => {
    const { watchlist, lists } = createWatchlist();

    await expect(watchlist.removeSymbolFromList("red", " nse:tcs ")).resolves.toBe(true);
    expect(lists.red?.symbols).toEqual([]);
  });

  it("rejects symbol add and remove when the active list is a combo", async () => {
    const combo = { id: "c1", title: "Combo", memberListIds: ["default"] };
    const { watchlist } = createWatchlist(comboStorage(combo));
    await watchlist.setActiveList("c1");

    await expect(watchlist.addSymbol("NSE:NEW")).rejects.toThrow("Combo lists are read-only.");
    await expect(watchlist.removeSymbol("NSE:RELIANCE")).rejects.toThrow(
      "Combo lists are read-only.",
    );
  });

  it("reads and updates watchlist settings", async () => {
    const { watchlist, values } = createWatchlist({
      [SETTINGS_KEY]: { showQuotes: false },
    });

    await expect(watchlist.getSettings()).resolves.toMatchObject({
      columns: { last: false, change: false, changePercent: false, turnover: false },
      columnWidths: {
        symbol: 95,
        last: 54,
        change: 44,
        changePercent: 44,
        turnover: 49,
      },
    });

    const columnWidths = {
      symbol: 184,
      last: 64,
      change: 56,
      changePercent: 54,
      turnover: 62,
    };
    await expect(watchlist.updateSettings({ columnWidths })).resolves.toMatchObject({
      columnWidths,
    });
    await expect(watchlist.getSettings()).resolves.toMatchObject({ columnWidths });
    expect(values.get(SETTINGS_KEY)).toMatchObject({ columnWidths });
  });

  it("notifies settings subscribers of storage changes", async () => {
    const { watchlist } = createWatchlist();
    const seen: unknown[] = [];
    const stop = watchlist.onSettingsChanged((settings) => seen.push(settings));

    await watchlist.updateSettings({
      columns: { last: false, change: true, changePercent: true, turnover: true },
    });
    stop();
    await watchlist.updateSettings({
      columnWidths: { symbol: 100, last: 50, change: 40, changePercent: 40, turnover: 45 },
    });

    expect(seen).toEqual([
      expect.objectContaining({
        columns: { last: false, change: true, changePercent: true, turnover: true },
      }),
    ]);
  });

  it("writes host lists through create, update, rename, save, and delete", async () => {
    const { watchlist, lists } = createWatchlist();

    const created = await watchlist.createList("New list", ["NSE:INFY"]);
    expect(created).toMatchObject({
      id: "created-1",
      title: "New list",
      kind: "host",
      symbols: ["NSE:INFY"],
    });

    await watchlist.updateList("created-1", ["NSE:WIPRO"]);
    expect(lists["created-1"]?.symbols).toEqual(["NSE:WIPRO"]);

    await watchlist.renameList("created-1", "Renamed");
    expect(lists["created-1"]?.title).toBe("Renamed");

    await expect(
      watchlist.saveList({
        id: "created-1",
        title: "Saved",
        symbols: ["NSE:HCL"],
      }),
    ).resolves.toBe(false);
    expect(lists["created-1"]).toMatchObject({ title: "Saved", symbols: ["NSE:HCL"] });

    await watchlist.deleteList("created-1");
    expect(lists["created-1"]).toBeUndefined();
  });

  it("rejects host mutations for combo ids", async () => {
    const combo = { id: "c1", title: "Combo", memberListIds: ["default"] };
    const { watchlist } = createWatchlist(comboStorage(combo));

    await expect(watchlist.updateList("c1", [])).rejects.toThrow("Combo lists are read-only.");
    await expect(watchlist.renameList("c1", "Nope")).rejects.toThrow("Combo lists are read-only.");
    await expect(watchlist.deleteList("c1")).rejects.toThrow("Combo lists are read-only.");
    await expect(watchlist.saveList({ id: "c1", title: "Nope", symbols: [] })).rejects.toThrow(
      "Combo lists are read-only.",
    );
  });

  it("reads and moves symbols between colored lists", async () => {
    const { watchlist, lists } = createWatchlist();

    await expect(watchlist.getSymbolColor("NSE:TCS")).resolves.toBe("Red");

    await watchlist.setSymbolColor("NSE:TCS", "Green");
    const greenId = Object.values(lists).find((list) => list.title === "Green")?.id;
    expect(lists.red?.symbols).toEqual([]);
    expect(greenId).toBeDefined();
    expect(lists[greenId!]?.symbols).toEqual(["NSE:TCS"]);
    await expect(watchlist.getSymbolColor("NSE:TCS")).resolves.toBe("Green");

    await watchlist.setSymbolColor("NSE:TCS", null);
    expect(lists[greenId!]?.symbols).toEqual([]);
    await expect(watchlist.getSymbolColor("NSE:TCS")).resolves.toBeNull();
  });

  it("creates a missing color list when assigning a color", async () => {
    const { watchlist, lists } = createWatchlist();

    await watchlist.setSymbolColor("NSE:SBIN", "Blue");

    const blue = Object.values(lists).find((list) => list.title === "Blue");
    expect(blue?.symbols).toEqual(["NSE:SBIN"]);
    await expect(watchlist.getSymbolColor("NSE:SBIN")).resolves.toBe("Blue");
  });

  it("subscribes to host list events and cleans up", async () => {
    const { watchlist, events } = createWatchlist();
    const ids: string[] = [];
    const stop = watchlist.onListChanged((id) => ids.push(id));

    await vi.waitFor(() => {
      expect(events.listChanged.entries.size).toBe(1);
    });
    events.listChanged.fire("red");
    (events.listChanged.fire as unknown as (id: number) => void)(123);
    expect(ids).toEqual(["red", "123"]);

    stop();
    expect(events.listChanged.entries.size).toBe(0);
  });
});
