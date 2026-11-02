import { mount, tick, unmount } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ListSnapshot, ListSummary, WatchlistPageData } from "../../../../types/watchlist";
import Watchlist from "./Watchlist.svelte";

type Component = ReturnType<typeof mount>;

let component: Component | undefined;
let target: HTMLDivElement | undefined;

function snapshot(id: string, title: string, symbols: string[]): ListSnapshot {
  return { id, title, kind: "host", symbols };
}

function createApi(aSymbols = ["###Section", "A"]) {
  const lists: Record<string, ListSummary> = {
    a: { id: "a", title: "A", kind: "host" },
    b: { id: "b", title: "B", kind: "host" },
  };
  const snapshots: Record<string, ListSnapshot> = {
    a: snapshot("a", "A", aSymbols),
    b: snapshot("b", "B", ["###B Section", "B"]),
  };
  let active = "a";

  const api = {
    getPageData: vi.fn(async (): Promise<WatchlistPageData> => ({
      lists,
      activeId: active,
      snapshot: snapshots[active] ?? null,
    })),
    getAllLists: vi.fn(async () => lists),
    getActiveListId: vi.fn(async () => active),
    setActiveList: vi.fn(async (id: string) => {
      active = id;
    }),
    getList: vi.fn(async (id?: string) => snapshots[id ?? active] ?? null),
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

function resolvedSymbols(symbols: string[]) {
  return symbols.map((symbol) => ({
    symbol,
    name: symbol,
    ticker: symbol,
    description: "",
    logoUrl: null,
    resolved: true,
  }));
}

async function render(
  options: {
    chartSymbol?: string | null;
    aSymbols?: string[];
    resolveMany?: ReturnType<typeof vi.fn>;
  } = {},
): Promise<HTMLDivElement> {
  const { api } = createApi(options.aSymbols);
  const chart = createChart(options.chartSymbol ?? null);
  window.atlasWatchlist = api as any;
  window.atlasSymbols = {
    resolveMany:
      options.resolveMany ?? vi.fn(async (symbols: string[]) => resolvedSymbols(symbols)),
  } as any;
  window.__atlas_tv = { activeChart: () => chart } as any;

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

afterEach(() => {
  if (component) unmount(component);
  target?.remove();
  component = undefined;
  target = undefined;
  delete window.atlasWatchlist;
  delete window.atlasSymbols;
  delete window.__atlas_tv;
});

describe("Watchlist page", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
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
    expect((window.atlasWatchlist as any)?.setActiveList).toHaveBeenCalledWith("b");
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

  it("selects only the first ticker fallback match", async () => {
    const resolveMany = vi.fn(async (symbols: string[]) =>
      symbols.map((symbol) => ({
        symbol,
        name: symbol,
        ticker: "SHARED",
        description: "",
        logoUrl: null,
        resolved: true,
      })),
    );
    const root = await render({
      chartSymbol: "SHARED",
      aSymbols: ["B", "C"],
      resolveMany,
    });
    await vi.waitFor(() => {
      expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(2);
    });

    const selected = [...root.querySelectorAll(".atlas-watchlist__row.is-selected")];
    expect(selected).toHaveLength(1);
    expect(selected[0]?.getAttribute("data-symbol")).toBe("B");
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

  it("keeps resolved rows when reopening the menu", async () => {
    const resolveMany = vi.fn(async (symbols: string[]) => resolvedSymbols(symbols));
    const root = await render({ resolveMany });
    await vi.waitFor(() => {
      expect(resolveMany).toHaveBeenCalledTimes(1);
    });

    await openMenu(root);
    await vi.waitFor(() => {
      expect((window.atlasWatchlist as any)?.getPageData).toHaveBeenCalledTimes(2);
    });
    await tick();

    expect(resolveMany).toHaveBeenCalledTimes(1);
  });

  it("ignores a stale page-load rejection after switching lists", async () => {
    const root = await render();
    await vi.waitFor(() => {
      expect(root.querySelector(".atlas-watchlist__switcher-title")?.textContent).toBe("A");
    });

    let rejectStale: (reason: Error) => void = () => {};
    const stale = new Promise<WatchlistPageData>((_resolve, reject) => {
      rejectStale = reject;
    });
    (window.atlasWatchlist as any).getPageData.mockReturnValueOnce(stale);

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
