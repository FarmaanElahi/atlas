import { mount, tick, unmount } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SearchSymbolResultItem } from "@atlas/types/chart";
import type { SymbolsApi } from "@atlas/core/lib/symbols/symbols";
import type { WatchList } from "@atlas/core/lib/watchlist/watchlist";
import WatchlistAddSymbol from "./WatchlistAddSymbol.svelte";

type Component = ReturnType<typeof mount>;

let component: Component | undefined;
let target: HTMLDivElement | undefined;

beforeEach(() => {
  HTMLElement.prototype.scrollIntoView = vi.fn();
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close() {
    this.open = false;
    this.dispatchEvent(new Event("close"));
  };
});

afterEach(() => {
  if (component) unmount(component);
  target?.remove();
  component = undefined;
  target = undefined;
  delete window.atlasSymbols;
  delete window.atlasWatchlist;
});

describe("WatchlistAddSymbol", () => {
  it("searches and adds a selected result to the active list", async () => {
    const result: SearchSymbolResultItem = {
      symbol: "RELIANCE-EQ",
      full_name: "RELIANCE INDUSTRIES",
      name: "RELIANCE INDUSTRIES",
      ticker: "NSEE2885:RELIANCE INDUSTRIES",
      exchange: "NSE",
    };
    const search = vi.fn(async () => [result]);
    const addSymbolToList = vi.fn(async () => true);
    const onAdded = vi.fn();
    const onClose = vi.fn();

    window.atlasSymbols = { search } as unknown as SymbolsApi;
    window.atlasWatchlist = {
      addSymbolToList,
      getSymbolColor: vi.fn(async () => null),
      onListChanged: vi.fn(() => () => {}),
      onListAdded: vi.fn(() => () => {}),
      onListRemoved: vi.fn(() => () => {}),
      onListRenamed: vi.fn(() => () => {}),
    } as unknown as WatchList;

    target = document.createElement("div");
    document.body.append(target);
    component = mount(WatchlistAddSymbol, {
      target,
      props: {
        listId: "a",
        existingSymbols: [],
        onAdded,
        onRemoved: vi.fn(),
        onFocus: vi.fn(async () => {}),
        onClose,
      },
    });

    const input = target.querySelector<HTMLInputElement>('input[type="search"]');
    if (!input) throw new Error("Search input missing");
    input.value = "RELIANCE";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    target.querySelector("form")?.dispatchEvent(new SubmitEvent("submit", { bubbles: true }));

    await vi.waitFor(() => {
      expect(search).toHaveBeenCalledWith("RELIANCE");
      expect(target?.querySelectorAll(".atlas-watchlist__result-row")).toHaveLength(1);
    });

    target.querySelector<HTMLButtonElement>(".atlas-watchlist__result-add")?.click();

    await vi.waitFor(() => {
      expect(addSymbolToList).toHaveBeenCalledWith("a", "NSEE2885:RELIANCE INDUSTRIES");
      expect(onAdded).toHaveBeenCalledWith("NSEE2885:RELIANCE INDUSTRIES");
      expect(onClose).not.toHaveBeenCalled();
      expect(target?.querySelector(".atlas-watchlist__result-focus")).not.toBeNull();
    });
  });

  it("selects the first result and toggles it with Enter", async () => {
    const reliance: SearchSymbolResultItem = {
      symbol: "RELIANCE-EQ",
      full_name: "RELIANCE INDUSTRIES",
      name: "RELIANCE INDUSTRIES",
      ticker: "NSEE2885:RELIANCE INDUSTRIES",
      exchange: "NSE",
    };
    const tcs: SearchSymbolResultItem = {
      symbol: "TCS-EQ",
      full_name: "TATA CONSULTANCY SERVICES",
      name: "TATA CONSULTANCY SERVICES",
      ticker: "NSEE11536:TATA CONSULTANCY SERVICES",
      exchange: "NSE",
    };
    const search = vi.fn(async () => [reliance, tcs]);
    const addSymbolToList = vi.fn(async () => true);
    const removeSymbolFromList = vi.fn(async () => true);
    const onAdded = vi.fn();
    const onRemoved = vi.fn();

    window.atlasSymbols = { search } as unknown as SymbolsApi;
    window.atlasWatchlist = {
      addSymbolToList,
      removeSymbolFromList,
      getSymbolColor: vi.fn(async () => null),
      onListChanged: vi.fn(() => () => {}),
      onListAdded: vi.fn(() => () => {}),
      onListRemoved: vi.fn(() => () => {}),
      onListRenamed: vi.fn(() => () => {}),
    } as unknown as WatchList;

    target = document.createElement("div");
    document.body.append(target);
    component = mount(WatchlistAddSymbol, {
      target,
      props: {
        listId: "a",
        existingSymbols: [],
        onAdded,
        onRemoved,
        onFocus: vi.fn(async () => {}),
        onClose: vi.fn(),
      },
    });

    const input = target.querySelector<HTMLInputElement>('input[type="search"]');
    if (!input) throw new Error("Search input missing");
    input.value = "REL";
    input.dispatchEvent(new Event("input", { bubbles: true }));

    await vi.waitFor(() => {
      expect(target?.querySelectorAll(".atlas-watchlist__result-row")).toHaveLength(2);
    });

    let rows = [...target.querySelectorAll<HTMLElement>(".atlas-watchlist__result-row")];
    expect(rows[0]?.classList.contains("is-selected")).toBe(true);
    expect(rows[0]?.getAttribute("aria-selected")).toBe("true");

    input.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    await tick();
    rows = [...target.querySelectorAll<HTMLElement>(".atlas-watchlist__result-row")];
    expect(rows[1]?.classList.contains("is-selected")).toBe(true);

    input.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }));
    await tick();
    rows = [...target.querySelectorAll<HTMLElement>(".atlas-watchlist__result-row")];
    expect(rows[0]?.classList.contains("is-selected")).toBe(true);

    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    await vi.waitFor(() => {
      expect(addSymbolToList).toHaveBeenCalledWith("a", "NSEE2885:RELIANCE INDUSTRIES");
      expect(onAdded).toHaveBeenCalledWith("NSEE2885:RELIANCE INDUSTRIES");
    });

    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    await vi.waitFor(() => {
      expect(removeSymbolFromList).toHaveBeenCalledWith("a", "NSEE2885:RELIANCE INDUSTRIES");
      expect(onRemoved).toHaveBeenCalledWith("NSEE2885:RELIANCE INDUSTRIES");
    });
    expect(search).toHaveBeenCalledTimes(1);
  });

  it("focuses an existing symbol from the result icon", async () => {
    const result: SearchSymbolResultItem = {
      symbol: "RELIANCE-EQ",
      full_name: "RELIANCE INDUSTRIES",
      name: "RELIANCE INDUSTRIES",
      ticker: "NSEE2885:RELIANCE INDUSTRIES",
      exchange: "NSE",
    };
    const search = vi.fn(async () => [result]);
    const addSymbolToList = vi.fn(async () => false);
    const onFocus = vi.fn(async () => {});

    window.atlasSymbols = { search } as unknown as SymbolsApi;
    window.atlasWatchlist = {
      addSymbolToList,
      getSymbolColor: vi.fn(async () => null),
      onListChanged: vi.fn(() => () => {}),
      onListAdded: vi.fn(() => () => {}),
      onListRemoved: vi.fn(() => () => {}),
      onListRenamed: vi.fn(() => () => {}),
    } as unknown as WatchList;

    target = document.createElement("div");
    document.body.append(target);
    component = mount(WatchlistAddSymbol, {
      target,
      props: {
        listId: "a",
        existingSymbols: ["NSEE2885:RELIANCE INDUSTRIES"],
        onAdded: vi.fn(),
        onRemoved: vi.fn(),
        onFocus,
        onClose: vi.fn(),
      },
    });

    const input = target.querySelector<HTMLInputElement>('input[type="search"]');
    if (!input) throw new Error("Search input missing");
    input.value = "RELIANCE";
    input.dispatchEvent(new Event("input", { bubbles: true }));

    await vi.waitFor(() => {
      expect(target?.querySelectorAll(".atlas-watchlist__result-row")).toHaveLength(1);
    });

    target.querySelector<HTMLButtonElement>(".atlas-watchlist__result-focus")?.click();

    await vi.waitFor(() => {
      expect(onFocus).toHaveBeenCalledWith("NSEE2885:RELIANCE INDUSTRIES");
      expect(addSymbolToList).not.toHaveBeenCalled();
    });
  });

  it("shows focus and delete actions for an existing symbol", async () => {
    const result: SearchSymbolResultItem = {
      symbol: "RELIANCE-EQ",
      full_name: "RELIANCE INDUSTRIES",
      name: "RELIANCE INDUSTRIES",
      ticker: "NSEE2885:RELIANCE INDUSTRIES",
      exchange: "NSE",
    };
    const removeSymbolFromList = vi.fn(async () => true);
    const onRemoved = vi.fn();

    window.atlasSymbols = { search: vi.fn(async () => [result]) } as unknown as SymbolsApi;
    window.atlasWatchlist = {
      removeSymbolFromList,
      getSymbolColor: vi.fn(async () => null),
      onListChanged: vi.fn(() => () => {}),
      onListAdded: vi.fn(() => () => {}),
      onListRemoved: vi.fn(() => () => {}),
      onListRenamed: vi.fn(() => () => {}),
    } as unknown as WatchList;

    target = document.createElement("div");
    document.body.append(target);
    component = mount(WatchlistAddSymbol, {
      target,
      props: {
        listId: "a",
        existingSymbols: ["NSEE2885:RELIANCE INDUSTRIES"],
        onAdded: vi.fn(),
        onRemoved,
        onFocus: vi.fn(async () => {}),
        onClose: vi.fn(),
      },
    });

    const input = target.querySelector<HTMLInputElement>('input[type="search"]');
    if (!input) throw new Error("Search input missing");
    input.value = "RELIANCE";
    input.dispatchEvent(new Event("input", { bubbles: true }));

    await vi.waitFor(() => {
      expect(target?.querySelector(".atlas-watchlist__result-focus")).not.toBeNull();
      expect(target?.querySelector(".atlas-watchlist__result-add")).toBeNull();
    });

    target.querySelector<HTMLButtonElement>(".atlas-watchlist__result-delete")?.click();

    await vi.waitFor(() => {
      expect(removeSymbolFromList).toHaveBeenCalledWith("a", "NSEE2885:RELIANCE INDUSTRIES");
      expect(onRemoved).toHaveBeenCalledWith("NSEE2885:RELIANCE INDUSTRIES");
    });
  });
});
