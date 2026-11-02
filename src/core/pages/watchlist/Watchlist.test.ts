import { mount, tick, unmount } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ChartWidget, QuoteData } from "@atlas/types/chart";
import type { QuotesApi } from "@atlas/core/lib/quotes/quotes";
import type { SymbolsApi } from "@atlas/core/lib/symbols/symbols";
import type { WatchList } from "@atlas/core/lib/watchlist/watchlist";
import Watchlist from "./Watchlist.svelte";

type Component = ReturnType<typeof mount>;

let component: Component | undefined;
let target: HTMLDivElement | undefined;

function createApi(aSymbols = ["###Section", "A"], initialFavorites: string[] = []) {
  const lists = {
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

  const api = {
    getAllLists: vi.fn(async () => lists),
    getActiveListId: vi.fn(async () => active),
    setActiveList: vi.fn(async (id: string) => {
      active = id;
    }),
    getList: vi.fn(async (id: string) => snapshots[id] ?? null),
    updateList: vi.fn(async (id: string, symbols: string[]) => {
      snapshots[id] = [...symbols];
      for (const listener of listChangedListeners) listener(id);
    }),
    removeSymbolFromList: vi.fn(async (id: string, symbol: string) => {
      const symbols = snapshots[id] ?? [];
      if (!symbols.includes(symbol)) return false;
      snapshots[id] = symbols.filter((item) => item !== symbol);
      return true;
    }),
    createList: vi.fn(async (title: string) => {
      const id = `created-${++created}`;
      const list = { id, title, kind: "host" };
      lists[id as keyof typeof lists] = list as never;
      snapshots[id] = [];
      return list;
    }),
    createCombo: vi.fn(async (title: string, memberListIds: string[]) => {
      const id = `combo-${++created}`;
      const combo = { id, title, memberListIds: [...memberListIds] };
      lists[id as keyof typeof lists] = { id, title, kind: "combo" } as never;
      snapshots[id] = memberListIds.flatMap((memberId) => snapshots[memberId] ?? []);
      return combo;
    }),
    getFavorites: vi.fn(async () => favorites),
    setFavorites: vi.fn(async (ids: string[]) => {
      favorites = [...ids];
    }),
    onFavoritesChanged: vi.fn(() => () => {}),
    getSettings: vi.fn(async () => ({
      showLogos: true,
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
      showLogos: true,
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
  };

  return { api, snapshots };
}

function createChart(activeSymbol: string | null = null) {
  return {
    symbol: vi.fn(() => activeSymbol),
    setSymbol: vi.fn(async () => {}),
    onSymbolChanged: vi.fn(() => ({
      subscribe: vi.fn(),
      unsubscribe: vi.fn(),
    })),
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
  window.atlasWatchlist = api as unknown as WatchList;
  window.atlasSymbols = {
    resolve: options.resolve ?? vi.fn(async (symbol: string) => resolved(symbol)),
  } as unknown as SymbolsApi;
  window.atlasQuotes = options.quotes as unknown as QuotesApi;
  window.__atlas_tv = { activeChart: () => chart } as unknown as ChartWidget;

  target = document.createElement("div");
  document.body.append(target);
  component = mount(Watchlist, { target });
  return target;
}

async function openMenu(root: HTMLDivElement): Promise<HTMLButtonElement[]> {
  const trigger = root.querySelector<HTMLButtonElement>(".atlas-watchlist__switcher-button");
  await vi.waitFor(() => {
    expect(trigger?.disabled).toBe(false);
  });
  trigger?.click();
  await vi.waitFor(() => {
    expect(root.querySelector(".atlas-watchlist__menu")).not.toBeNull();
  });
  return [...root.querySelectorAll<HTMLButtonElement>(".atlas-watchlist__menu-item")];
}

async function openOverflow(root: HTMLDivElement): Promise<HTMLButtonElement[]> {
  root.querySelector<HTMLButtonElement>(".atlas-watchlist__overflow-button")?.click();
  await vi.waitFor(() => {
    expect(root.querySelector(".atlas-watchlist__overflow-menu")).not.toBeNull();
  });
  return [...root.querySelectorAll<HTMLButtonElement>(".atlas-watchlist__overflow-item")];
}

afterEach(() => {
  if (component) unmount(component);
  target?.remove();
  component = undefined;
  target = undefined;
  delete window.atlasWatchlist;
  delete window.atlasSymbols;
  delete window.atlasQuotes;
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

  it("switches the rendered list through the header menu", async () => {
    const root = await render();
    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-watchlist__switcher-title")?.textContent).toBe("A");
    });

    root.querySelector<HTMLButtonElement>(".atlas-watchlist__switcher-button")?.click();
    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-watchlist__menu")).not.toBeNull();
    });

    const items = [...root.querySelectorAll<HTMLButtonElement>(".atlas-watchlist__menu-item")];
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

    items[0]?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await tick();

    expect(root.querySelector(".atlas-watchlist__menu")).toBeNull();
    expect(document.activeElement).toBe(root.querySelector(".atlas-watchlist__switcher-button"));
  });

  it("closes the menu when Tab moves focus", async () => {
    const root = await render();
    const items = await openMenu(root);
    items[0]?.focus();

    items[0]?.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true }));
    await tick();

    expect(root.querySelector(".atlas-watchlist__menu")).toBeNull();
  });

  it("shows favorited lists in the top rail", async () => {
    const root = await render({ favorites: ["b"] });

    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__favorite")).toHaveLength(1);
    });
    const favorite = root.querySelector(".atlas-watchlist__favorite");
    expect(favorite?.textContent.trim()).toBe("B");
    expect(favorite?.querySelector(".atlas-watchlist__favorite-title")).toBeNull();

    root.querySelector<HTMLButtonElement>(".atlas-watchlist__favorite")?.click();
    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-watchlist__switcher-title")?.textContent).toBe("B");
    });
  });

  it("adds a favorite from the switcher menu", async () => {
    const root = await render();
    await openMenu(root);

    root.querySelector<HTMLButtonElement>(".atlas-watchlist__favorite-toggle")?.click();

    await vi.waitFor(() => {
      expect(
        (window.atlasWatchlist as unknown as { setFavorites: ReturnType<typeof vi.fn> })
          .setFavorites,
      ).toHaveBeenCalledWith(["a"]);
      expect(root.querySelectorAll(".atlas-watchlist__favorite")).toHaveLength(1);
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
      expect(root.querySelector(".atlas-watchlist__context")).not.toBeNull();
    });

    const menuItems = [
      ...root.querySelectorAll<HTMLButtonElement>(".atlas-watchlist__context-item"),
    ];
    menuItems.find((item) => item.textContent.trim() === "Add a section")?.click();
    await vi.waitFor(() => {
      expect(root.querySelector('dialog[aria-label="Add section"]')).not.toBeNull();
    });

    const dialog = root.querySelector<HTMLDialogElement>('dialog[aria-label="Add section"]');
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

  it("creates a list from the overflow menu and switches to it", async () => {
    const root = await render();
    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-watchlist__switcher-title")?.textContent).toBe("A");
    });

    const items = await openOverflow(root);
    items[0]?.click();
    await vi.waitFor(() => {
      expect(root.querySelector('dialog[aria-label="Add new list"]')).not.toBeNull();
    });
    expect(
      root.querySelector(".atlas-watchlist__overflow-button")?.getAttribute("aria-expanded"),
    ).toBe("false");
    expect(root.querySelector(".atlas-watchlist__overflow-menu")).toBeNull();

    const dialog = root.querySelector<HTMLDialogElement>('dialog[aria-label="Add new list"]');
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
      expect(root.querySelector('dialog[aria-label="Add combo list"]')).not.toBeNull();
    });
    expect(root.querySelector(".atlas-watchlist__overflow-menu")).toBeNull();

    const dialog = root.querySelector<HTMLDialogElement>('dialog[aria-label="Add combo list"]');
    const input = dialog?.querySelector<HTMLInputElement>("input");
    if (!input) throw new Error("Combo name input missing");
    input.value = "My combo";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    const checks = [
      ...(dialog?.querySelectorAll<HTMLInputElement>('input[type="checkbox"]') ?? []),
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

    const search = vi.fn(async () => [{ symbol: "B", ticker: "B", name: "B" }]);
    (window.atlasSymbols as unknown as { search: typeof search }).search = search;

    root.querySelector<HTMLButtonElement>('[aria-label="Add symbol"]')?.click();
    await vi.waitFor(() => {
      expect(root.querySelector("dialog.atlas-watchlist__dialog")).not.toBeNull();
    });
    const dialog = root.querySelector<HTMLDialogElement>("dialog.atlas-watchlist__dialog");
    const input = dialog?.querySelector<HTMLInputElement>('input[type="search"]');
    if (!input) throw new Error("Add symbol search input missing");
    input.value = "B";
    input.dispatchEvent(new Event("input", { bubbles: true }));

    await vi.waitFor(() => {
      expect(dialog?.querySelector(".atlas-watchlist__result-add")).not.toBeNull();
    });
    dialog?.querySelector<HTMLButtonElement>(".atlas-watchlist__result-add")?.click();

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

  it("shows the quote columns in the header", async () => {
    const root = await render();
    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-watchlist__columns")?.textContent).toContain("Last");
    });

    expect(root.querySelector(".atlas-watchlist__columns")?.textContent).toContain("Chg");
    expect(root.querySelector(".atlas-watchlist__columns")?.textContent).toContain("Chg%");
    expect(root.querySelector(".atlas-watchlist__columns")?.textContent).toContain("T");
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
      removeSymbol: ReturnType<typeof vi.fn>;
      getList: ReturnType<typeof vi.fn>;
    };
    watchlist.removeSymbol.mockResolvedValueOnce(false);
    watchlist.getList.mockResolvedValueOnce([]);

    root.querySelector<HTMLButtonElement>(".atlas-watchlist__row-delete")?.click();

    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(0);
    });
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

    emit?.({ s: "ok", n: "T:A", v: { lp: 123.45, ch: -1.2, chp: -0.96 } });
    await tick();

    const row = root.querySelector(".atlas-watchlist__row");
    expect(row?.textContent).toContain("123.45");
    expect(row?.textContent).toContain("-1.20");
    expect(row?.textContent).toContain("-0.96%");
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
      v: { lp: 300, high_price: 0, low_price: 0, volume: 10_000_000 },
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
