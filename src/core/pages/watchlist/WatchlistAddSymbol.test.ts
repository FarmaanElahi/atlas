import { mount, unmount } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SearchSymbolResultItem } from "@atlas/types/chart";
import type { SymbolsApi } from "@atlas/core/lib/symbols/symbols";
import type { WatchList } from "@atlas/core/lib/watchlist/watchlist";
import WatchlistAddSymbol from "./WatchlistAddSymbol.svelte";

type Component = ReturnType<typeof mount>;

let component: Component | undefined;
let target: HTMLDivElement | undefined;

beforeEach(() => {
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
    const addSymbol = vi.fn(async () => true);
    const onAdded = vi.fn();
    const onClose = vi.fn();

    window.atlasSymbols = { search } as unknown as SymbolsApi;
    window.atlasWatchlist = { addSymbol } as unknown as WatchList;

    target = document.createElement("div");
    document.body.append(target);
    component = mount(WatchlistAddSymbol, {
      target,
      props: { onAdded, onFocus: vi.fn(async () => {}), onClose },
    });

    const input = target.querySelector<HTMLInputElement>('input[type="search"]');
    if (!input) throw new Error("Search input missing");
    input.value = "RELIANCE";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    target.querySelector("form")?.dispatchEvent(new SubmitEvent("submit", { bubbles: true }));

    await vi.waitFor(() => {
      expect(search).toHaveBeenCalledWith("RELIANCE");
      expect(target?.querySelectorAll(".atlas-watchlist__result")).toHaveLength(1);
    });

    target.querySelector<HTMLButtonElement>(".atlas-watchlist__result")?.click();

    await vi.waitFor(() => {
      expect(addSymbol).toHaveBeenCalledWith("NSEE2885:RELIANCE INDUSTRIES");
      expect(onAdded).toHaveBeenCalledTimes(1);
      expect(onClose).toHaveBeenCalledTimes(1);
    });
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
    const addSymbol = vi.fn(async () => false);
    const onFocus = vi.fn(async () => {});

    window.atlasSymbols = { search } as unknown as SymbolsApi;
    window.atlasWatchlist = { addSymbol } as unknown as WatchList;

    target = document.createElement("div");
    document.body.append(target);
    component = mount(WatchlistAddSymbol, {
      target,
      props: { onAdded: vi.fn(), onFocus, onClose: vi.fn() },
    });

    const input = target.querySelector<HTMLInputElement>('input[type="search"]');
    if (!input) throw new Error("Search input missing");
    input.value = "RELIANCE";
    input.dispatchEvent(new Event("input", { bubbles: true }));

    await vi.waitFor(() => {
      expect(target?.querySelectorAll(".atlas-watchlist__result")).toHaveLength(1);
    });

    target.querySelector<HTMLButtonElement>(".atlas-watchlist__result-focus")?.click();

    await vi.waitFor(() => {
      expect(onFocus).toHaveBeenCalledWith("NSEE2885:RELIANCE INDUSTRIES");
      expect(addSymbol).not.toHaveBeenCalled();
    });
  });
});
