import { mount, tick, unmount } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ChartWidget, QuoteData, SymbolInfo } from "@atlas/types/chart";
import { addDateKeyDays, istTodayKey } from "@atlas/core/lib/earnings/calendar";
import type { EarningsApi } from "@atlas/core/lib/earnings/earnings";
import type { EarningsEvent, EarningsState } from "@atlas/core/lib/earnings/types";
import type { HalalStockApi } from "@atlas/core/lib/halal/halal";
import type { HalalStockResult } from "@atlas/core/lib/halal/types";
import type { QuotesApi } from "@atlas/core/lib/quotes/quotes";
import type { SymbolsApi } from "@atlas/core/lib/symbols/symbols";
import type { WatchList } from "@atlas/core/lib/watchlist/watchlist";
import Watchlist from "./Watchlist.svelte";

type Component = ReturnType<typeof mount>;

let component: Component | undefined;
let target: HTMLDivElement | undefined;
let currentChart: ReturnType<typeof createChart> | undefined;

function createApi(aSymbols = ["###Section", "A"], initialFavorites: string[] = []) {
  const lists: Record<
    string,
    {
      id: string;
      title: string;
      kind: "host" | "combo";
      color?: string;
      symbols?: string[];
      memberListIds?: string[];
    }
  > = {
    a: { id: "a", title: "A", kind: "host" },
    b: { id: "b", title: "B", kind: "host", color: "Blue" },
  };
  const snapshots: Record<string, string[]> = {
    a: aSymbols,
    b: ["###B Section", "B"],
  };
  let active = "a";
  let favorites = [...initialFavorites];
  let created = 0;
  const listChangedListeners = new Set<(id: string) => void>();
  const activeListListeners = new Set<() => void>();

  const api = {
    getAllLists: vi.fn(async () => lists),
    getActiveListId: vi.fn(async () => active),
    setActiveList: vi.fn(async (id: string) => {
      active = id;
    }),
    getList: vi.fn(async (id: string) => {
      const list = lists[id];
      if (list?.kind === "combo") {
        return (list.memberListIds ?? []).flatMap((memberId) => snapshots[memberId] ?? []);
      }
      return snapshots[id] ?? null;
    }),
    updateList: vi.fn(async (id: string, symbols: string[]) => {
      snapshots[id] = [...symbols];
      for (const listener of listChangedListeners) listener(id);
    }),
    addSymbolToList: vi.fn(async (id: string, symbol: string) => {
      const symbols = snapshots[id] ?? [];
      if (symbols.includes(symbol)) return false;
      snapshots[id] = [...symbols, symbol];
      for (const listener of listChangedListeners) listener(id);
      return true;
    }),
    removeSymbolFromList: vi.fn(async (id: string, symbol: string) => {
      const symbols = snapshots[id] ?? [];
      if (!symbols.includes(symbol)) return false;
      snapshots[id] = symbols.filter((item) => item !== symbol);
      for (const listener of listChangedListeners) listener(id);
      return true;
    }),
    createList: vi.fn(async (title: string) => {
      const id = `created-${++created}`;
      const list = { id, title, kind: "host" as const };
      lists[id] = list;
      snapshots[id] = [];
      return list;
    }),
    createCombo: vi.fn(async (title: string, memberListIds: string[]) => {
      const id = `combo-${++created}`;
      const combo = { id, title, memberListIds: [...memberListIds] };
      lists[id] = { id, title, kind: "combo", memberListIds: [...memberListIds] };
      snapshots[id] = memberListIds.flatMap((memberId) => snapshots[memberId] ?? []);
      return combo;
    }),
    renameList: vi.fn(async (id: string, title: string) => {
      const list = lists[id];
      if (list) list.title = title;
    }),
    deleteList: vi.fn(async (id: string) => {
      delete lists[id];
      delete snapshots[id];
      if (active === id)
        active = Object.keys(lists).find((key) => lists[key]?.kind === "host") ?? "";
    }),
    updateCombo: vi.fn(async (id: string, patch: { title?: string; memberListIds?: string[] }) => {
      const list = lists[id];
      if (!list) return;
      if (patch.title !== undefined) list.title = patch.title;
      if (patch.memberListIds !== undefined) {
        list.memberListIds = [...patch.memberListIds];
        snapshots[id] = patch.memberListIds.flatMap((memberId) => snapshots[memberId] ?? []);
      }
    }),
    deleteCombo: vi.fn(async (id: string) => {
      delete lists[id];
      delete snapshots[id];
      if (active === id)
        active = Object.keys(lists).find((key) => lists[key]?.kind === "host") ?? "";
    }),
    getFavorites: vi.fn(async () => favorites),
    setFavorites: vi.fn(async (ids: string[]) => {
      favorites = [...ids];
    }),
    onFavoritesChanged: vi.fn(() => () => {}),
    getSettings: vi.fn(async () => ({
      columns: { last: true, change: true, changePercent: true, turnover: true },
      columnWidths: {
        symbol: 95,
        last: 54,
        change: 44,
        changePercent: 44,
        turnover: 49,
      },
    })),
    updateSettings: vi.fn(async (patch: Record<string, unknown>) => ({
      columns: { last: true, change: true, changePercent: true, turnover: true },
      columnWidths: {
        symbol: 95,
        last: 54,
        change: 44,
        changePercent: 44,
        turnover: 49,
      },
      ...patch,
    })),
    onSettingsChanged: vi.fn(() => () => {}),
    addSymbol: vi.fn(async () => true),
    removeSymbol: vi.fn(async () => true),
    getSymbolColor: vi.fn(async () => null),
    setSymbolColor: vi.fn(async () => {}),
    getLastColor: vi.fn(async () => null),
    setLastColor: vi.fn(async () => {}),
    onListChanged: vi.fn((listener: (id: string) => void) => {
      listChangedListeners.add(listener);
      return () => listChangedListeners.delete(listener);
    }),
    onListAdded: vi.fn(() => () => {}),
    onListRemoved: vi.fn(() => () => {}),
    onListRenamed: vi.fn(() => () => {}),
    onActiveListChanged: vi.fn((listener: () => void) => {
      activeListListeners.add(listener);
      return () => activeListListeners.delete(listener);
    }),
    onCombosChanged: vi.fn(() => () => {}),
    emitActiveListChanged: () => {
      for (const listener of activeListListeners) listener();
    },
  };

  return { api, snapshots };
}

function createChart(activeSymbol: string | null = null) {
  const symbolListeners = new Set<() => void>();

  return {
    symbol: vi.fn(() => activeSymbol),
    setSymbol: vi.fn(async () => {}),
    onSymbolChanged: vi.fn(() => ({
      subscribe: vi.fn((_context: unknown, listener: () => void) => {
        symbolListeners.add(listener);
      }),
      unsubscribe: vi.fn((_context: unknown, listener: () => void) => {
        symbolListeners.delete(listener);
      }),
    })),
    emitSymbolChanged: () => {
      for (const listener of symbolListeners) listener();
    },
    setActiveSymbol: (next: string | null) => {
      activeSymbol = next;
    },
  };
}

function resolved(symbol: string, ticker = symbol) {
  return {
    name: symbol,
    ticker,
    description: "",
    logo_urls: [],
  };
}

async function render(
  options: {
    chartSymbol?: string | null;
    aSymbols?: string[];
    favorites?: string[];
    resolve?: ReturnType<typeof vi.fn>;
    quotes?: Pick<QuotesApi, "subscribe">;
  } = {},
): Promise<HTMLDivElement> {
  const { api } = createApi(options.aSymbols, options.favorites);
  const chart = createChart(options.chartSymbol ?? null);
  currentChart = chart;
  window.atlasWatchlist = api as unknown as WatchList;
  window.atlasSymbols = {
    resolve: options.resolve ?? vi.fn(async (symbol: string) => resolved(symbol)),
  } as unknown as SymbolsApi;
  window.atlasQuotes = options.quotes as unknown as QuotesApi;
  window.__atlas_tv = { activeChart: () => chart } as unknown as ChartWidget;

  target = document.createElement("div");
  document.body.append(target);
  component = mount(Watchlist, { target });
  await tick();
  return target;
}

async function openMenu(root: HTMLDivElement): Promise<HTMLButtonElement[]> {
  const trigger = root.querySelector<HTMLButtonElement>(".atlas-watchlist__switcher-button");
  await vi.waitFor(() => {
    expect(trigger?.disabled).toBe(false);
    expect(trigger?.getAttribute("aria-expanded")).toBe("false");
  });
  trigger?.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0 }));
  await vi.waitFor(() => {
    expect(trigger?.getAttribute("aria-expanded")).toBe("true");
  });
  await tick();
  // Actions sit above the browser; list switching targets the rows only.
  return [
    ...root.querySelectorAll<HTMLButtonElement>(
      '.atlas-watchlist__menu-row [data-slot="menu-item"]',
    ),
  ];
}

async function openOverflow(root: HTMLDivElement): Promise<HTMLButtonElement[]> {
  root
    .querySelector<HTMLButtonElement>(".atlas-watchlist__overflow-button")
    ?.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0 }));
  await vi.waitFor(() => {
    expect(root.querySelector('[data-slot="menu-content"]')).not.toBeNull();
  });
  return [
    ...root.querySelectorAll<HTMLButtonElement>(
      '[data-slot="menu-item"], [data-slot="menu-checkbox-item"]',
    ),
  ];
}

afterEach(() => {
  if (component) unmount(component);
  target?.remove();
  component = undefined;
  target = undefined;
  currentChart = undefined;
  delete window.atlasWatchlist;
  delete window.atlasSymbols;
  delete window.atlasQuotes;
  delete window.atlasHalalStocks;
  delete window.atlasEarnings;
  delete window.__atlas_tv;
});

describe("Watchlist page", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    HTMLDialogElement.prototype.showModal = function showModal() {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function close() {
      this.open = false;
      this.dispatchEvent(new Event("close"));
    };
  });

  it("subscribes to host list and combo lifecycle events", async () => {
    await render();
    await vi.waitFor(() => {
      expect(document.querySelector(".atlas-watchlist__row")).not.toBeNull();
    });

    const api = window.atlasWatchlist as unknown as Record<string, ReturnType<typeof vi.fn>>;
    for (const event of [
      "onListChanged",
      "onListAdded",
      "onListRemoved",
      "onListRenamed",
      "onActiveListChanged",
      "onCombosChanged",
    ]) {
      expect(api[event]).toHaveBeenCalled();
    }
  });

  it("loads halal status dots for the visible watchlist rows", async () => {
    const check = vi.fn(async (symbols: string[]) =>
      symbols.map((symbol): HalalStockResult => ({
        symbol,
        name: null,
        status: "halal",
        verified: true,
        agency: "Zamzam Capital",
        source: "https://screener.zamzam-capital.com/",
        reason: null,
        checkedAt: 0,
      })),
    );
    window.atlasHalalStocks = { check } as unknown as HalalStockApi;

    const root = await render({ aSymbols: ["A", "B"] });

    await vi.waitFor(() => {
      expect(root.querySelector('.atlas-halal-dot[data-status="halal"]')).not.toBeNull();
    });
    expect(check).toHaveBeenCalledWith(["A", "B"]);
  });

  it("shows the active watchlist symbol count at the bottom", async () => {
    const root = await render({ aSymbols: ["###Section", "A", "B"] });

    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-watchlist__footer")?.textContent).toContain("2 symbols");
    });
  });

  it("shows an earnings flag for an upcoming event", async () => {
    const event: EarningsEvent = {
      exchange: "NSE",
      tradingSymbol: "A",
      company: "A Ltd",
      dateKey: addDateKeyDays(istTodayKey(), 1),
      status: "scheduled",
      announcedAt: null,
      note: "",
    };
    window.atlasEarnings = {
      subscribe: (listener: (state: EarningsState) => void) => {
        queueMicrotask(() =>
          listener({
            status: "ready",
            market: "NSE",
            events: [event],
            fetchedAt: 0,
            stale: false,
            loading: false,
            error: null,
          }),
        );
        return () => {};
      },
    } as unknown as EarningsApi;

    const root = await render({ aSymbols: ["A"] });

    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-earnings-flag.is-active")).not.toBeNull();
    });
    expect(root.querySelector<HTMLElement>(".atlas-earnings-flag")?.title).toContain("Earnings:");
    expect(root.querySelector<HTMLElement>(".atlas-halal-dot")?.title).toContain("Earnings:");
  });

  it("waits for every symbol resolution before showing the rows", async () => {
    const pending = new Map<string, (info: SymbolInfo | null) => void>();
    const resolve = vi.fn(
      (symbol: string) =>
        new Promise<SymbolInfo | null>((settle) => {
          pending.set(symbol, settle);
        }),
    );
    const root = await render({ aSymbols: ["A", "B"], resolve });

    await vi.waitFor(() => {
      expect(pending.size).toBe(2);
    });
    expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(0);
    expect(root.textContent).toContain("Loading watchlist");

    pending.get("A")?.(resolved("A"));
    await tick();
    expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(0);

    pending.get("B")?.(null);
    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(2);
    });
    expect(
      [...root.querySelectorAll<HTMLElement>(".atlas-watchlist__row")].map(
        (row) => row.dataset.symbol,
      ),
    ).toEqual(["A", "B"]);
  });

  it("follows a host active-list change", async () => {
    const root = await render();
    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-watchlist__switcher-title")?.textContent).toBe("A");
    });

    const api = window.atlasWatchlist as unknown as {
      setActiveList: (id: string) => Promise<void>;
      emitActiveListChanged: () => void;
    };
    await api.setActiveList("b");
    api.emitActiveListChanged();

    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-watchlist__switcher-title")?.textContent).toBe("B");
      expect(root.querySelector<HTMLElement>(".atlas-watchlist__row")?.dataset.symbol).toBe("B");
    });
  });

  it("keeps existing rows when the host re-reports symbol casing", async () => {
    const root = await render({ aSymbols: ["A", "B"] });
    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(2);
    });

    const before = [...root.querySelectorAll<HTMLButtonElement>(".atlas-watchlist__row")];
    const watchlist = window.atlasWatchlist as unknown as {
      updateList: (id: string, symbols: string[]) => Promise<void>;
      getList: ReturnType<typeof vi.fn>;
    };
    await watchlist.updateList("a", ["a", "B"]);
    await vi.waitFor(() => {
      expect(watchlist.getList).toHaveBeenCalledWith("a");
    });
    await tick();

    const after = [...root.querySelectorAll<HTMLButtonElement>(".atlas-watchlist__row")];
    expect(after[0]).toBe(before[0]);
    expect(after[1]).toBe(before[1]);
    expect(after[0]?.dataset.symbol).toBe("A");
    expect(after[1]?.dataset.symbol).toBe("B");
  });

  it("switches the rendered list through the header menu", async () => {
    const root = await render();
    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-watchlist__switcher-title")?.textContent).toBe("A");
    });

    const items = await openMenu(root);
    items[1]?.click();

    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-watchlist__switcher-title")?.textContent).toBe("B");
    });
    expect(
      (window.atlasWatchlist as unknown as { setActiveList: ReturnType<typeof vi.fn> })
        .setActiveList,
    ).toHaveBeenCalledWith("b");
  });

  it("collapses and expands a section without losing the page", async () => {
    const root = await render();
    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(1);
    });

    root.querySelector<HTMLButtonElement>(".atlas-watchlist__section")?.click();
    await tick();
    expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(0);

    root.querySelector<HTMLButtonElement>(".atlas-watchlist__section")?.click();
    await tick();
    expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(1);
  });

  it("expands a flat section only until the next section", async () => {
    const root = await render({ aSymbols: ["###First", "A", "B", "###Second", "C", "D"] });
    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(4);
      expect(root.querySelectorAll(".atlas-watchlist__section")).toHaveLength(2);
    });

    const sections = [...root.querySelectorAll<HTMLButtonElement>(".atlas-watchlist__section")];
    sections[0]?.click();
    await tick();
    expect(
      [...root.querySelectorAll<HTMLElement>(".atlas-watchlist__row")].map(
        (row) => row.dataset.symbol,
      ),
    ).toEqual(["C", "D"]);

    sections[1]?.click();
    await tick();
    expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(0);

    sections[0]?.click();
    await tick();
    expect(
      [...root.querySelectorAll<HTMLElement>(".atlas-watchlist__row")].map(
        (row) => row.dataset.symbol,
      ),
    ).toEqual(["A", "B"]);
  });

  it("renders empty sections without removing them", async () => {
    const root = await render({
      aSymbols: ["###Empty first", "###Second", "A", "###Empty last"],
    });
    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__section")).toHaveLength(3);
      expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(1);
    });
    expect(root.textContent).toContain("Empty first");
    expect(root.textContent).toContain("Empty last");
  });

  it("deletes a section by deleting its marker only", async () => {
    const root = await render({ aSymbols: ["###First", "A", "###Second", "B"] });
    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__section")).toHaveLength(2);
    });

    root.querySelector<HTMLButtonElement>(".atlas-watchlist__section")?.focus();
    root
      .querySelector<HTMLButtonElement>(".atlas-watchlist__section")
      ?.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true }));

    await vi.waitFor(() => {
      expect(
        (window.atlasWatchlist as unknown as { updateList: ReturnType<typeof vi.fn> }).updateList,
      ).toHaveBeenLastCalledWith("a", ["A", "###Second", "B"]);
      expect(root.querySelectorAll(".atlas-watchlist__section")).toHaveLength(1);
    });
  });

  it("keeps section collapse state scoped to its list", async () => {
    const root = await render();
    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(1);
    });

    root.querySelector<HTMLButtonElement>(".atlas-watchlist__section")?.click();
    await tick();
    expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(0);

    let items = await openMenu(root);
    items[1]?.click();
    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-watchlist__switcher-title")?.textContent).toBe("B");
    });
    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(1);
    });

    items = await openMenu(root);
    items[0]?.click();
    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-watchlist__switcher-title")?.textContent).toBe("A");
    });
    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(0);
    });
  });

  it("selects a row by trimmed raw symbol", async () => {
    const root = await render({ chartSymbol: " A ", aSymbols: ["A"] });
    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(1);
    });

    expect(root.querySelector(".atlas-watchlist__row")?.classList.contains("is-selected")).toBe(
      true,
    );
  });

  it("moves the selected row immediately when the chart switch is pending", async () => {
    const root = await render({ aSymbols: ["A", "B"] });
    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(2);
    });

    const chart = window.__atlas_tv?.activeChart?.() as unknown as {
      setSymbol: ReturnType<typeof vi.fn>;
    };
    chart.setSymbol.mockImplementation(() => new Promise<void>(() => {}));

    const rows = [...root.querySelectorAll<HTMLButtonElement>(".atlas-watchlist__row")];
    rows[1]?.click();
    await tick();

    expect(rows[1]?.classList.contains("is-selected")).toBe(true);
  });

  it("ignores stale chart symbol echoes while a switch is pending", async () => {
    const root = await render({ aSymbols: ["A", "B"] });
    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(2);
    });

    const chart = currentChart;
    if (!chart) throw new Error("Chart mock missing");

    chart.setActiveSymbol("A");
    chart.emitSymbolChanged();
    await tick();

    let finishSwitch!: () => void;
    chart.setSymbol.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finishSwitch = resolve;
        }),
    );

    const rows = [...root.querySelectorAll<HTMLButtonElement>(".atlas-watchlist__row")];
    rows[1]?.click();
    await tick();
    expect(rows[1]?.classList.contains("is-selected")).toBe(true);

    // The chart can emit the old symbol while the new switch is still loading.
    chart.setActiveSymbol("A");
    chart.emitSymbolChanged();
    await tick();
    expect(rows[1]?.classList.contains("is-selected")).toBe(true);
    expect(rows[0]?.classList.contains("is-selected")).toBe(false);

    chart.setActiveSymbol("B");
    chart.emitSymbolChanged();
    await tick();
    expect(rows[1]?.classList.contains("is-selected")).toBe(true);

    finishSwitch();
    await tick();
  });

  it("lets each row resolve its own symbol", async () => {
    const resolve = vi.fn(async (symbol: string) => ({
      ...resolved(symbol),
      name: `Name ${symbol}`,
    }));
    const root = await render({ aSymbols: ["A", "B"], resolve });
    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(2);
      expect(root.textContent).toContain("Name A");
      expect(root.textContent).toContain("Name B");
    });

    expect(resolve).toHaveBeenCalledWith("A");
    expect(resolve).toHaveBeenCalledWith("B");
  });

  it("navigates rows with Home, End, and arrow keys", async () => {
    const root = await render({ aSymbols: ["A", "B", "C"] });
    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(3);
    });

    const rows = [...root.querySelectorAll<HTMLButtonElement>(".atlas-watchlist__row")];
    rows[2]?.focus();
    rows[2]?.dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true }));
    expect(document.activeElement).toBe(rows[0]);

    rows[0]?.dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true }));
    expect(document.activeElement).toBe(rows[2]);

    rows[2]?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }));
    expect(document.activeElement).toBe(rows[1]);

    rows[1]?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    expect(document.activeElement).toBe(rows[2]);
  });

  it("returns focus to the switcher when Escape closes the menu", async () => {
    const root = await render();
    const items = await openMenu(root);
    items[0]?.focus();

    const content = root.querySelector<HTMLElement>('[data-slot="menu-content"]');
    content?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await tick();

    expect(root.querySelector('[data-slot="menu-content"]')).toBeNull();
    expect(document.activeElement).toBe(root.querySelector(".atlas-watchlist__switcher-button"));
  });

  it("closes the menu when Tab moves focus", async () => {
    const root = await render();
    const items = await openMenu(root);
    items[0]?.focus();

    const content = root.querySelector<HTMLElement>('[data-slot="menu-content"]');
    content?.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true }));
    await tick();

    expect(root.querySelector('[data-slot="menu-content"]')).toBeNull();
  });

  it("shows favorited lists in the top rail", async () => {
    const root = await render({ favorites: ["b"] });

    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__favorite")).toHaveLength(1);
    });
    const favorite = root.querySelector(".atlas-watchlist__favorite");
    expect(favorite?.getAttribute("title")).toBe("B");
    expect(favorite?.querySelector(".atlas-color-ribbon")).not.toBeNull();
    expect(favorite?.textContent.trim()).toBe("");
    expect(favorite?.querySelector(".atlas-watchlist__favorite-title")).toBeNull();

    root.querySelector<HTMLButtonElement>(".atlas-watchlist__favorite")?.click();
    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-watchlist__switcher-title")?.textContent).toBe("B");
    });
  });

  it("adds a favorite from the switcher menu", async () => {
    const root = await render();
    await openMenu(root);

    root
      .querySelector<HTMLButtonElement>(
        '.atlas-watchlist__favorite-toggle[aria-label="Add A to favorites"]',
      )
      ?.click();

    await vi.waitFor(() => {
      expect(
        (window.atlasWatchlist as unknown as { setFavorites: ReturnType<typeof vi.fn> })
          .setFavorites,
      ).toHaveBeenCalledWith(["a"]);
      expect(root.querySelectorAll(".atlas-watchlist__favorite")).toHaveLength(1);
    });
  });

  it("uses a horizontal context color row and toggles a color", async () => {
    const root = await render({ aSymbols: ["A", "B"] });
    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(2);
    });

    const firstRow = root.querySelector<HTMLButtonElement>(".atlas-watchlist__row");
    firstRow?.dispatchEvent(
      new MouseEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
        clientX: 20,
        clientY: 20,
      }),
    );
    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-watchlist__context-swatch")).not.toBeNull();
    });

    const swatches = [
      ...root.querySelectorAll<HTMLButtonElement>(".atlas-watchlist__context-swatch"),
    ];
    expect(swatches).toHaveLength(7);
    expect(root.textContent).not.toContain("Clear flag");

    const red = swatches.find((swatch) => swatch.getAttribute("aria-label") === "Red flag");
    red?.click();
    await vi.waitFor(() => {
      expect(
        (window.atlasWatchlist as unknown as { setSymbolColor: ReturnType<typeof vi.fn> })
          .setSymbolColor,
      ).toHaveBeenCalledWith("A", "Red");
    });

    await vi.waitFor(() => {
      expect(
        root
          .querySelector(".atlas-watchlist__context-swatch.is-selected")
          ?.getAttribute("aria-label"),
      ).toBe("Red flag");
    });

    root.querySelector<HTMLButtonElement>(".atlas-watchlist__context-swatch.is-selected")?.click();
    await vi.waitFor(() => {
      expect(
        (window.atlasWatchlist as unknown as { setSymbolColor: ReturnType<typeof vi.fn> })
          .setSymbolColor,
      ).toHaveBeenLastCalledWith("A", null);
    });
  });

  it("adds a section immediately after the selected symbol", async () => {
    const root = await render({ aSymbols: ["A", "B"] });
    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(2);
    });

    const firstRow = root.querySelector<HTMLButtonElement>(".atlas-watchlist__row");
    if (!firstRow) throw new Error("First row missing");
    firstRow.dispatchEvent(
      new MouseEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
        clientX: 20,
        clientY: 20,
      }),
    );
    await vi.waitFor(() => {
      expect(root.querySelector('[data-slot="menu-content"]')).not.toBeNull();
    });

    const menuItems = [...root.querySelectorAll<HTMLButtonElement>('[data-slot="menu-item"]')];
    menuItems.find((item) => item.textContent.trim() === "Add a section")?.click();
    await vi.waitFor(() => {
      expect(
        root.querySelector('[data-slot="dialog-content"][aria-label="Add section"]'),
      ).not.toBeNull();
    });

    const dialog = root.querySelector<HTMLDialogElement>(
      '[data-slot="dialog-content"][aria-label="Add section"]',
    );
    const input = dialog?.querySelector<HTMLInputElement>("input");
    if (!input) throw new Error("Section name input missing");
    input.value = "After A";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    dialog?.querySelector("form")?.dispatchEvent(new SubmitEvent("submit", { bubbles: true }));

    await vi.waitFor(() => {
      expect(
        (window.atlasWatchlist as unknown as { updateList: ReturnType<typeof vi.fn> }).updateList,
      ).toHaveBeenCalledWith("a", ["A", "###After A", "B"]);
      expect(root.querySelectorAll(".atlas-watchlist__section")).toHaveLength(1);
      expect(root.textContent).toContain("After A");
    });
  });

  it("opens add-symbol from the empty-state button", async () => {
    const root = await render({ aSymbols: [] });
    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-watchlist__empty-action")).not.toBeNull();
    });

    root.querySelector<HTMLButtonElement>(".atlas-watchlist__empty-action")?.click();
    await vi.waitFor(() => {
      expect(
        root.querySelector('[data-slot="dialog-content"][aria-label="Add symbol"]'),
      ).not.toBeNull();
    });
  });

  it("adds a section to the end from the overflow menu", async () => {
    const root = await render({ aSymbols: [] });
    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-watchlist__empty-action")).not.toBeNull();
    });

    const items = await openOverflow(root);
    items.find((item) => item.textContent.trim() === "Add section")?.click();
    await vi.waitFor(() => {
      expect(
        root.querySelector('[data-slot="dialog-content"][aria-label="Add section"]'),
      ).not.toBeNull();
    });

    const dialog = root.querySelector<HTMLDialogElement>(
      '[data-slot="dialog-content"][aria-label="Add section"]',
    );
    const input = dialog?.querySelector<HTMLInputElement>("input");
    if (!input) throw new Error("Section name input missing");
    input.value = "New section";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    dialog?.querySelector("form")?.dispatchEvent(new SubmitEvent("submit", { bubbles: true }));

    await vi.waitFor(() => {
      expect(
        (window.atlasWatchlist as unknown as { updateList: ReturnType<typeof vi.fn> }).updateList,
      ).toHaveBeenLastCalledWith("a", ["###New section"]);
      expect(root.querySelectorAll(".atlas-watchlist__section")).toHaveLength(1);
    });
  });

  it("creates a list from the overflow menu and switches to it", async () => {
    const root = await render();
    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-watchlist__switcher-title")?.textContent).toBe("A");
    });

    const items = await openOverflow(root);
    items[0]?.click();
    await vi.waitFor(() => {
      expect(
        root.querySelector('[data-slot="dialog-content"][aria-label="Add new list"]'),
      ).not.toBeNull();
    });
    expect(
      root.querySelector(".atlas-watchlist__overflow-button")?.getAttribute("aria-expanded"),
    ).toBe("false");
    expect(root.querySelector('[data-slot="menu-content"]')).toBeNull();

    const dialog = root.querySelector<HTMLElement>(
      '[data-slot="dialog-content"][aria-label="Add new list"]',
    );
    const input = dialog?.querySelector<HTMLInputElement>("input");
    if (!input) throw new Error("List name input missing");
    input.value = "My list";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    dialog?.querySelector("form")?.dispatchEvent(new SubmitEvent("submit", { bubbles: true }));

    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-watchlist__switcher-title")?.textContent).toBe("My list");
    });
    expect(
      (window.atlasWatchlist as unknown as { createList: ReturnType<typeof vi.fn> }).createList,
    ).toHaveBeenCalledWith("My list");
  });

  it("creates a combo from selected host lists and switches to it", async () => {
    const root = await render();
    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-watchlist__switcher-title")?.textContent).toBe("A");
    });

    const items = await openOverflow(root);
    items[1]?.click();
    await vi.waitFor(() => {
      expect(
        root.querySelector('[data-slot="dialog-content"][aria-label="Add combo list"]'),
      ).not.toBeNull();
    });
    expect(root.querySelector('[data-slot="menu-content"]')).toBeNull();

    const dialog = root.querySelector<HTMLDialogElement>(
      '[data-slot="dialog-content"][aria-label="Add combo list"]',
    );
    const input = dialog?.querySelector<HTMLInputElement>("input");
    if (!input) throw new Error("Combo name input missing");
    input.value = "My combo";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    const checks = [
      ...(dialog?.querySelectorAll<HTMLButtonElement>('[data-slot="checkbox"]') ?? []),
    ];
    checks[0]?.click();
    checks[1]?.click();
    await tick();
    dialog?.querySelector("form")?.dispatchEvent(new SubmitEvent("submit", { bubbles: true }));

    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-watchlist__switcher-title")?.textContent).toBe("My combo");
    });
    expect(
      (window.atlasWatchlist as unknown as { createCombo: ReturnType<typeof vi.fn> }).createCombo,
    ).toHaveBeenCalledWith("My combo", ["a", "b"]);
    expect(
      root.querySelector<HTMLButtonElement>('[aria-label="Combos are read-only"]')?.disabled,
    ).toBe(true);
  });

  it("updates the active combo when a member list changes", async () => {
    const root = await render();
    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-watchlist__switcher-title")?.textContent).toBe("A");
    });

    const items = await openOverflow(root);
    items[1]?.click();
    await vi.waitFor(() => {
      expect(
        root.querySelector('[data-slot="dialog-content"][aria-label="Add combo list"]'),
      ).not.toBeNull();
    });

    const dialog = root.querySelector<HTMLDialogElement>(
      '[data-slot="dialog-content"][aria-label="Add combo list"]',
    );
    const input = dialog?.querySelector<HTMLInputElement>("input");
    if (!input) throw new Error("Combo name input missing");
    input.value = "My combo";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    for (const check of dialog?.querySelectorAll<HTMLButtonElement>('[data-slot="checkbox"]') ??
      []) {
      check.click();
    }
    await tick();
    dialog?.querySelector("form")?.dispatchEvent(new SubmitEvent("submit", { bubbles: true }));

    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-watchlist__switcher-title")?.textContent).toBe("My combo");
    });

    const rendered = () =>
      [...root.querySelectorAll<HTMLElement>(".atlas-watchlist__row")].map(
        (row) => row.dataset.symbol,
      );
    expect(rendered()).toEqual(["A", "B"]);

    const watchlist = window.atlasWatchlist as unknown as {
      updateList: (id: string, symbols: string[]) => Promise<void>;
      removeSymbolFromList: (id: string, symbol: string) => Promise<boolean>;
    };

    await watchlist.updateList("a", ["###Section", "A", "C"]);
    await vi.waitFor(() => {
      expect(rendered()).toEqual(["A", "C", "B"]);
    });

    await watchlist.removeSymbolFromList("b", "B");
    await vi.waitFor(() => {
      expect(rendered()).toEqual(["A", "C"]);
    });
  });

  it("renames the active host list", async () => {
    const root = await render();
    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-watchlist__switcher-title")?.textContent).toBe("A");
    });

    const items = await openOverflow(root);
    items.find((item) => item.textContent.trim() === "Rename list")?.click();
    await vi.waitFor(() => {
      expect(
        root.querySelector('[data-slot="dialog-content"][aria-label="Rename list"]'),
      ).not.toBeNull();
    });

    const dialog = root.querySelector<HTMLElement>(
      '[data-slot="dialog-content"][aria-label="Rename list"]',
    );
    const input = dialog?.querySelector<HTMLInputElement>("input");
    if (!input) throw new Error("List name input missing");
    expect(input.value).toBe("A");
    input.value = "Renamed list";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    dialog?.querySelector("form")?.dispatchEvent(new SubmitEvent("submit", { bubbles: true }));

    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-watchlist__switcher-title")?.textContent).toBe(
        "Renamed list",
      );
    });
    expect(
      (window.atlasWatchlist as unknown as { renameList: ReturnType<typeof vi.fn> }).renameList,
    ).toHaveBeenCalledWith("a", "Renamed list");
  });

  it("edits and deletes the active combo", async () => {
    const root = await render();
    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-watchlist__switcher-title")?.textContent).toBe("A");
    });

    let items = await openOverflow(root);
    items[1]?.click();
    await vi.waitFor(() => {
      expect(
        root.querySelector('[data-slot="dialog-content"][aria-label="Add combo list"]'),
      ).not.toBeNull();
    });

    let dialog = root.querySelector<HTMLDialogElement>(
      '[data-slot="dialog-content"][aria-label="Add combo list"]',
    );
    let input = dialog?.querySelector<HTMLInputElement>("input");
    if (!input) throw new Error("Combo name input missing");
    input.value = "My combo";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    dialog?.querySelectorAll<HTMLButtonElement>('[data-slot="checkbox"]')[0]?.click();
    await tick();
    dialog?.querySelector("form")?.dispatchEvent(new SubmitEvent("submit", { bubbles: true }));

    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-watchlist__switcher-title")?.textContent).toBe("My combo");
    });

    items = await openOverflow(root);
    items.find((item) => item.textContent.trim() === "Edit combo")?.click();
    await vi.waitFor(() => {
      expect(
        root.querySelector('[data-slot="dialog-content"][aria-label="Edit combo list"]'),
      ).not.toBeNull();
    });

    dialog = root.querySelector<HTMLDialogElement>(
      '[data-slot="dialog-content"][aria-label="Edit combo list"]',
    );
    input = dialog?.querySelector<HTMLInputElement>("input");
    if (!input) throw new Error("Combo name input missing");
    expect(input.value).toBe("My combo");
    input.value = "Renamed combo";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    dialog?.querySelectorAll<HTMLButtonElement>('[data-slot="checkbox"]')[1]?.click();
    dialog?.querySelector("form")?.dispatchEvent(new SubmitEvent("submit", { bubbles: true }));

    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-watchlist__switcher-title")?.textContent).toBe(
        "Renamed combo",
      );
    });
    expect(
      (window.atlasWatchlist as unknown as { updateCombo: ReturnType<typeof vi.fn> }).updateCombo,
    ).toHaveBeenCalledWith("combo-1", { title: "Renamed combo", memberListIds: ["a", "b"] });

    items = await openOverflow(root);
    items.find((item) => item.textContent.trim() === "Delete combo")?.click();
    await vi.waitFor(() => {
      expect(
        root.querySelector('[data-slot="alert-dialog-content"][aria-label="Delete combo"]'),
      ).not.toBeNull();
    });
    root
      .querySelector<HTMLDialogElement>(
        '[data-slot="alert-dialog-content"][aria-label="Delete combo"]',
      )
      ?.querySelector<HTMLButtonElement>('[data-variant="destructive"]')
      ?.click();

    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-watchlist__switcher-title")?.textContent).toBe("A");
    });
    expect(
      (window.atlasWatchlist as unknown as { deleteCombo: ReturnType<typeof vi.fn> }).deleteCombo,
    ).toHaveBeenCalledWith("combo-1");
  });

  it("deletes the active host list after confirmation", async () => {
    const root = await render();
    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-watchlist__switcher-title")?.textContent).toBe("A");
    });

    const items = await openOverflow(root);
    items.find((item) => item.textContent.trim() === "Delete list")?.click();
    await vi.waitFor(() => {
      expect(
        root.querySelector('[data-slot="alert-dialog-content"][aria-label="Delete list"]'),
      ).not.toBeNull();
    });
    root
      .querySelector<HTMLDialogElement>(
        '[data-slot="alert-dialog-content"][aria-label="Delete list"]',
      )
      ?.querySelector<HTMLButtonElement>('[data-variant="destructive"]')
      ?.click();

    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-watchlist__switcher-title")?.textContent).toBe("B");
    });
    const watchlist = window.atlasWatchlist as unknown as {
      deleteList: ReturnType<typeof vi.fn>;
      setActiveList: ReturnType<typeof vi.fn>;
    };
    expect(watchlist.setActiveList).toHaveBeenCalledWith("b");
    expect(watchlist.deleteList).toHaveBeenCalledWith("a");
  });

  it("applies column visibility across watchlists", async () => {
    const root = await render();
    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-watchlist__columns")?.textContent).toContain("Last");
    });

    const overflowItems = await openOverflow(root);
    overflowItems.find((item) => item.textContent.trim() === "Last")?.click();
    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-watchlist__columns")?.textContent).not.toContain("Last");
    });

    const menuItems = await openMenu(root);
    menuItems[1]?.click();
    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-watchlist__switcher-title")?.textContent).toBe("B");
    });
    expect(root.querySelector(".atlas-watchlist__columns")?.textContent).not.toContain("Last");
  });

  it("keeps existing rows resolved when another symbol is added", async () => {
    const resolve = vi.fn(async (symbol: string) => ({
      ...resolved(symbol),
      name: `Name ${symbol}`,
      ticker: `T:${symbol}`,
    }));
    const subscribe = vi.fn((ticker: string, listener: (quote: QuoteData) => void) => {
      void ticker;
      void listener;
      return vi.fn();
    });
    const root = await render({ aSymbols: ["A"], resolve, quotes: { subscribe } });
    await vi.waitFor(() => {
      expect(resolve).toHaveBeenCalledWith("A");
      expect(subscribe).toHaveBeenCalledWith("T:A", expect.any(Function));
      expect(root.textContent).toContain("Name A");
    });

    await (
      window.atlasWatchlist as unknown as {
        addSymbolToList: (id: string, symbol: string) => Promise<boolean>;
      }
    ).addSymbolToList("a", "B");

    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(2);
      expect(subscribe).toHaveBeenCalledWith("T:B", expect.any(Function));
    });
    expect(resolve.mock.calls.filter(([symbol]) => symbol === "A")).toHaveLength(1);
    expect(subscribe.mock.calls.filter(([ticker]) => ticker === "T:A")).toHaveLength(1);
  });

  it("sorts the host list order and persists the new order", async () => {
    const root = await render({ aSymbols: ["B", "A"] });
    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(2);
    });

    const watchlist = window.atlasWatchlist as unknown as {
      updateList: ReturnType<typeof vi.fn>;
      getList: (id: string) => Promise<string[] | null>;
    };
    root.querySelector<HTMLButtonElement>('[aria-label="Sort by Symbol"]')?.click();

    await vi.waitFor(() => {
      expect(root.querySelector<HTMLElement>(".atlas-watchlist__row")?.dataset.sortSymbol).toBe(
        "A",
      );
    });
    expect(watchlist.updateList).toHaveBeenCalledWith("a", ["A", "B"]);
    await expect(watchlist.getList("a")).resolves.toEqual(["A", "B"]);
    expect(root.querySelector(".atlas-watchlist__sort-arrow")?.textContent).toBe("↑");

    root.querySelector<HTMLButtonElement>('[aria-label="Restore watchlist order"]')?.click();
    await vi.waitFor(() => {
      expect(watchlist.updateList).toHaveBeenLastCalledWith("a", ["B", "A"]);
      expect(root.querySelector<HTMLElement>(".atlas-watchlist__row")?.dataset.sortSymbol).toBe(
        "B",
      );
    });
    expect(root.querySelector('[aria-label="Restore watchlist order"]')).toBeNull();
    expect(root.querySelector(".atlas-watchlist__sort-arrow")).toBeNull();
  });

  it("deletes a selected row while a sort is active", async () => {
    const root = await render({ aSymbols: ["B", "A"] });
    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(2);
    });

    root.querySelector<HTMLButtonElement>('[aria-label="Sort by Symbol"]')?.click();
    await vi.waitFor(() => {
      expect(root.querySelector<HTMLElement>(".atlas-watchlist__row")?.dataset.sortSymbol).toBe(
        "A",
      );
      expect(root.querySelector(".atlas-watchlist__sort-arrow")?.textContent).toBe("↑");
    });

    root.querySelector<HTMLButtonElement>(".atlas-watchlist__row")?.click();
    root.querySelector<HTMLButtonElement>(".atlas-watchlist__row-delete")?.click();

    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(1);
    });
    expect(
      (window.atlasWatchlist as unknown as { removeSymbolFromList: ReturnType<typeof vi.fn> })
        .removeSymbolFromList,
    ).toHaveBeenCalledWith("a", "A");
  });

  it("sorts by color with uncolored symbols first in ascending order", async () => {
    const root = await render({ aSymbols: ["A", "C", "B"] });
    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(3);
    });

    const watchlist = window.atlasWatchlist as unknown as {
      getAllLists: ReturnType<typeof vi.fn>;
      updateList: ReturnType<typeof vi.fn>;
    };
    watchlist.getAllLists.mockResolvedValue({
      a: { id: "a", title: "A", kind: "host", symbols: ["A", "C", "B"] },
      red: { id: "red", title: "Red", kind: "host", color: "Red", symbols: ["A"] },
      blue: { id: "blue", title: "Blue", kind: "host", color: "Blue", symbols: ["B"] },
    });

    const colorSort = root.querySelector<HTMLButtonElement>('[aria-label="Sort by color"]');
    colorSort?.click();

    await vi.waitFor(() => {
      expect(watchlist.updateList).toHaveBeenLastCalledWith("a", ["C", "A", "B"]);
      expect(root.querySelector<HTMLElement>(".atlas-watchlist__row")?.dataset.sortSymbol).toBe(
        "C",
      );
    });
    expect(colorSort?.classList.contains("is-active")).toBe(true);

    colorSort?.click();
    await vi.waitFor(() => {
      expect(watchlist.updateList).toHaveBeenLastCalledWith("a", ["A", "B", "C"]);
      expect(root.querySelector<HTMLElement>(".atlas-watchlist__row")?.dataset.sortSymbol).toBe(
        "A",
      );
    });
    expect(root.querySelector('[aria-label="Restore watchlist order"]')).not.toBeNull();

    colorSort?.click();
    await vi.waitFor(() => {
      expect(watchlist.updateList).toHaveBeenLastCalledWith("a", ["A", "C", "B"]);
      expect(root.querySelector<HTMLElement>(".atlas-watchlist__row")?.dataset.sortSymbol).toBe(
        "A",
      );
    });
    await vi.waitFor(() => {
      expect(colorSort?.classList.contains("is-active")).toBe(false);
      expect(root.querySelector('[aria-label="Restore watchlist order"]')).toBeNull();
    });
  });

  it("shows the quote columns in the header", async () => {
    const root = await render();
    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-watchlist__columns")?.textContent).toContain("Last");
    });

    expect(root.querySelector(".atlas-watchlist__columns")?.textContent).toContain("Chg");
    expect(root.querySelector(".atlas-watchlist__columns")?.textContent).toContain("Chg%");
    expect(root.querySelector(".atlas-watchlist__columns")?.textContent).toContain("Turnover");
  });

  it("toggles a column from the overflow menu", async () => {
    const root = await render();
    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-watchlist__columns")?.textContent).toContain("Last");
    });

    const items = await openOverflow(root);
    items.find((item) => item.textContent.trim() === "Last")?.click();

    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-watchlist__columns")?.textContent).not.toContain("Last");
    });
    expect(
      (window.atlasWatchlist as unknown as { updateSettings: ReturnType<typeof vi.fn> })
        .updateSettings,
    ).toHaveBeenCalledWith({
      columns: { last: false, change: true, changePercent: true, turnover: true },
    });
  });

  it("reconciles a stale row when the host delete returns false", async () => {
    const root = await render({ aSymbols: ["A"] });
    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(1);
    });

    const watchlist = window.atlasWatchlist as unknown as {
      removeSymbolFromList: ReturnType<typeof vi.fn>;
      getList: ReturnType<typeof vi.fn>;
    };
    watchlist.removeSymbolFromList.mockResolvedValueOnce(false);
    watchlist.getList.mockResolvedValueOnce([]);

    root.querySelector<HTMLButtonElement>(".atlas-watchlist__row-delete")?.click();

    await vi.waitFor(() => {
      expect(watchlist.removeSymbolFromList).toHaveBeenCalledWith("a", "A");
      expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(0);
    });
  });

  it("deletes a selected row from the displayed list", async () => {
    const root = await render({ aSymbols: ["A"] });
    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(1);
    });

    root.querySelector<HTMLButtonElement>(".atlas-watchlist__row")?.click();
    await vi.waitFor(() => {
      expect(
        root.querySelector(".atlas-watchlist__row-wrap")?.classList.contains("is-selected"),
      ).toBe(true);
    });

    root.querySelector<HTMLButtonElement>(".atlas-watchlist__row-delete")?.click();

    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(0);
    });
    expect(
      (window.atlasWatchlist as unknown as { removeSymbolFromList: ReturnType<typeof vi.fn> })
        .removeSymbolFromList,
    ).toHaveBeenCalledWith("a", "A");
  });

  it("selects the next row after deleting the selected row with the trash action", async () => {
    const root = await render({ aSymbols: ["A", "B", "C"] });
    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(3);
    });

    const rows = [...root.querySelectorAll<HTMLButtonElement>(".atlas-watchlist__row")];
    rows[1]?.click();
    await vi.waitFor(() => {
      expect(rows[1]?.classList.contains("is-selected")).toBe(true);
    });

    root.querySelectorAll<HTMLButtonElement>(".atlas-watchlist__row-delete")[1]?.click();

    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(2);
      expect(
        root.querySelector<HTMLElement>(".atlas-watchlist__row.is-selected")?.dataset.symbol,
      ).toBe("C");
    });
    expect(currentChart?.setSymbol).toHaveBeenLastCalledWith("C");
  });

  it("selects the next row after deleting the selected row with the keyboard", async () => {
    const root = await render({ aSymbols: ["A", "B", "C"] });
    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(3);
    });

    const rows = [...root.querySelectorAll<HTMLButtonElement>(".atlas-watchlist__row")];
    rows[1]?.click();
    await vi.waitFor(() => {
      expect(rows[1]?.classList.contains("is-selected")).toBe(true);
    });

    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true }));

    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(2);
      expect(
        root.querySelector<HTMLElement>(".atlas-watchlist__row.is-selected")?.dataset.symbol,
      ).toBe("C");
    });
    expect(currentChart?.setSymbol).toHaveBeenLastCalledWith("C");
  });

  it("keeps the selection in the table when the last row is deleted", async () => {
    const root = await render({ aSymbols: ["A", "B", "C"] });
    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(3);
    });

    const rows = [...root.querySelectorAll<HTMLButtonElement>(".atlas-watchlist__row")];
    rows[2]?.click();
    await vi.waitFor(() => {
      expect(rows[2]?.classList.contains("is-selected")).toBe(true);
    });

    root.querySelectorAll<HTMLButtonElement>(".atlas-watchlist__row-delete")[2]?.click();

    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(2);
      expect(
        root.querySelector<HTMLElement>(".atlas-watchlist__row.is-selected")?.dataset.symbol,
      ).toBe("B");
    });
  });

  it("does not move selection when the host delete fails and the row remains", async () => {
    const root = await render({ aSymbols: ["A", "B"] });
    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(2);
    });

    const rows = [...root.querySelectorAll<HTMLButtonElement>(".atlas-watchlist__row")];
    rows[1]?.click();
    await vi.waitFor(() => {
      expect(rows[1]?.classList.contains("is-selected")).toBe(true);
    });

    const watchlist = window.atlasWatchlist as unknown as {
      removeSymbolFromList: ReturnType<typeof vi.fn>;
      getList: ReturnType<typeof vi.fn>;
    };
    watchlist.removeSymbolFromList.mockResolvedValueOnce(false);
    watchlist.getList.mockResolvedValueOnce(["A", "B"]);

    rows[1]?.parentElement
      ?.querySelector<HTMLButtonElement>(".atlas-watchlist__row-delete")
      ?.click();

    await vi.waitFor(() => {
      expect(watchlist.removeSymbolFromList).toHaveBeenCalledWith("a", "B");
      expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(2);
      expect(rows[1]?.classList.contains("is-selected")).toBe(true);
    });
  });

  it("deletes the selected row with Delete when the chart holds focus", async () => {
    const root = await render({ aSymbols: ["A", "B"] });
    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(2);
    });

    const rows = [...root.querySelectorAll<HTMLButtonElement>(".atlas-watchlist__row")];
    rows[1]?.click();
    await vi.waitFor(() => {
      expect(rows[1]?.classList.contains("is-selected")).toBe(true);
    });

    // The chart moves focus to its canvas after a symbol switch, so Delete
    // reaches the page body rather than the row button.
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true }));

    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(1);
    });
    expect(
      (window.atlasWatchlist as unknown as { removeSymbolFromList: ReturnType<typeof vi.fn> })
        .removeSymbolFromList,
    ).toHaveBeenCalledWith("a", "B");
  });

  it("deletes the selected row with Backspace when the chart holds focus", async () => {
    const root = await render({ aSymbols: ["A", "B"] });
    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(2);
    });

    const rows = [...root.querySelectorAll<HTMLButtonElement>(".atlas-watchlist__row")];
    rows[1]?.click();
    await vi.waitFor(() => {
      expect(rows[1]?.classList.contains("is-selected")).toBe(true);
    });

    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Backspace", bubbles: true }));

    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(1);
    });
    expect(
      (window.atlasWatchlist as unknown as { removeSymbolFromList: ReturnType<typeof vi.fn> })
        .removeSymbolFromList,
    ).toHaveBeenCalledWith("a", "B");
  });

  it("deletes a symbol from the context menu", async () => {
    const root = await render({ aSymbols: ["A"] });
    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(1);
    });

    root
      .querySelector<HTMLButtonElement>(".atlas-watchlist__row")
      ?.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: 100, clientY: 100 }));
    await vi.waitFor(() => {
      expect(root.querySelector('[data-slot="menu-content"]')).not.toBeNull();
    });

    [...root.querySelectorAll<HTMLButtonElement>('[data-slot="menu-item"]')]
      .find((item) => item.textContent.includes("Delete"))
      ?.click();

    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(0);
    });
    expect(
      (window.atlasWatchlist as unknown as { removeSymbolFromList: ReturnType<typeof vi.fn> })
        .removeSymbolFromList,
    ).toHaveBeenCalledWith("a", "A");
  });

  it("subscribes after resolution and unsubscribes when the row unmounts", async () => {
    const unsubscribe = vi.fn();
    const subscribe = vi.fn(() => unsubscribe);
    const resolve = vi.fn(async (symbol: string) => ({
      ...resolved(symbol),
      ticker: `T:${symbol}`,
    }));

    await render({ aSymbols: ["A"], resolve, quotes: { subscribe } });
    await vi.waitFor(() => {
      expect(subscribe).toHaveBeenCalledWith("T:A", expect.any(Function));
    });

    if (component) unmount(component);
    component = undefined;

    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  it("renders last, change, and change percent from the row subscription", async () => {
    let emit: ((quote: QuoteData) => void) | undefined;
    const subscribe = vi.fn((_ticker: string, listener: (quote: QuoteData) => void) => {
      emit = listener;
      return vi.fn();
    });
    const resolve = vi.fn(async (symbol: string) => ({
      ...resolved(symbol),
      ticker: `T:${symbol}`,
    }));

    const root = await render({ aSymbols: ["A"], resolve, quotes: { subscribe } });
    await vi.waitFor(() => {
      expect(subscribe).toHaveBeenCalled();
    });

    emit?.({ s: "ok", n: "T:A", v: { lp: 123.45, ch: -1.2, chp: -0.96, ltt: 1_000 } });
    await tick();

    const row = root.querySelector(".atlas-watchlist__row");
    expect(row?.textContent).toContain("123.45");
    expect(row?.textContent).toContain("-1.20");
    expect(row?.textContent).toContain("-0.96%");

    const last = row?.querySelector<HTMLElement>('[data-column="last"]');
    const change = row?.querySelector<HTMLElement>('[data-column="change"]');
    const changePercent = row?.querySelector<HTMLElement>('[data-column="changePercent"]');
    expect(last?.classList.contains("is-negative")).toBe(false);
    expect(last?.classList.contains("is-positive")).toBe(false);
    expect(change?.classList.contains("is-negative")).toBe(true);
    expect(changePercent?.classList.contains("is-negative")).toBe(true);
  });

  it("computes turnover from HLC3 and volume in crores", async () => {
    let emit: ((quote: QuoteData) => void) | undefined;
    const subscribe = vi.fn((_ticker: string, listener: (quote: QuoteData) => void) => {
      emit = listener;
      return vi.fn();
    });
    const resolve = vi.fn(async (symbol: string) => ({
      ...resolved(symbol),
      ticker: `T:${symbol}`,
      high: 330,
      low: 300,
      close: 300,
    }));

    const root = await render({ aSymbols: ["A"], resolve, quotes: { subscribe } });
    await vi.waitFor(() => {
      expect(subscribe).toHaveBeenCalled();
    });

    emit?.({
      s: "ok",
      n: "T:A",
      v: { lp: 300, high_price: 0, low_price: 0, volume: 10_000_000, ltt: 1_000 },
    });
    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-watchlist__row")?.textContent).toContain("310.0");
    });
  });

  it("ignores a stale page-load rejection after switching lists", async () => {
    const root = await render();
    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-watchlist__switcher-title")?.textContent).toBe("A");
    });

    let rejectStale: (reason: Error) => void = () => {};
    const stale = new Promise<never>((_resolve, reject) => {
      rejectStale = reject;
    });
    (
      window.atlasWatchlist as unknown as { getList: ReturnType<typeof vi.fn> }
    ).getList.mockReturnValueOnce(stale);

    const items = await openMenu(root);
    items[1]?.click();
    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-watchlist__switcher-title")?.textContent).toBe("B");
    });

    rejectStale(new Error("stale page load"));
    await tick();

    expect(root.querySelector(".atlas-watchlist__state")).toBeNull();
    expect(root.querySelector(".atlas-watchlist__switcher-title")?.textContent).toBe("B");
  });
});
