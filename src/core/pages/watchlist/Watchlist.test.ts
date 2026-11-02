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

function createApi() {
  const lists: Record<string, ListSummary> = {
    a: { id: "a", title: "A", kind: "host" },
    b: { id: "b", title: "B", kind: "host" },
  };
  const snapshots: Record<string, ListSnapshot> = {
    a: snapshot("a", "A", ["###Section", "A"]),
    b: snapshot("b", "B", ["B"]),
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

function createChart() {
  return {
    symbol: vi.fn(() => null),
    setSymbol: vi.fn(async () => {}),
    onSymbolChanged: vi.fn(() => ({
      subscribe: vi.fn(),
      unsubscribe: vi.fn(),
    })),
  };
}

async function render(): Promise<HTMLDivElement> {
  const { api } = createApi();
  const chart = createChart();
  window.atlasWatchlist = api as any;
  window.atlasSymbols = {
    resolveMany: vi.fn(async (symbols: string[]) =>
      symbols.map((symbol) => ({
        symbol,
        name: symbol,
        ticker: symbol,
        description: "",
        logoUrl: null,
        resolved: true,
      })),
    ),
  } as any;
  window.__atlas_tv = { activeChart: () => chart } as any;

  target = document.createElement("div");
  document.body.append(target);
  component = mount(Watchlist, { target });
  return target;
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
});
