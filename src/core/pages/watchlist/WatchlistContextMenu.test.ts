import { mount, tick, unmount } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { WatchList } from "@atlas/core/lib/watchlist/watchlist";
import WatchlistContextMenu from "./WatchlistContextMenu.svelte";

type Component = ReturnType<typeof mount>;

let component: Component | undefined;
let target: HTMLDivElement | undefined;

afterEach(() => {
  if (component) unmount(component);
  target?.remove();
  component = undefined;
  target = undefined;
  delete window.atlasWatchlist;
});

describe("WatchlistContextMenu", () => {
  it("shows flag colors and toggles host list membership", async () => {
    const onAddToList = vi.fn(async () => {});
    const onRemoveFromList = vi.fn(async () => {});
    const onFocus = vi.fn();
    const onAddSymbol = vi.fn();
    const onCreateList = vi.fn();
    const onAddSection = vi.fn();
    const onDelete = vi.fn();
    window.atlasWatchlist = {
      getSymbolColor: vi.fn(async () => "Red"),
    } as unknown as WatchList;

    target = document.createElement("div");
    document.body.append(target);
    component = mount(WatchlistContextMenu, {
      target,
      props: {
        symbol: "NSEE2885:RELIANCE INDUSTRIES",
        x: 10,
        y: 10,
        lists: {
          a: { id: "a", title: "A", kind: "host", symbols: ["NSEE2885:RELIANCE INDUSTRIES"] },
          b: { id: "b", title: "B", kind: "host", symbols: [] },
        },
        activeId: "a",
        onAddToList,
        onRemoveFromList,
        onFocus,
        onAddSymbol,
        onCreateList,
        onAddSection,
        onDelete,
        onClose: vi.fn(),
      },
    });

    const title = target.querySelector(".atlas-watchlist__context-title")?.textContent;
    expect(title).toContain("Flag/Unflag RELIANCE INDUSTRIES");
    await vi.waitFor(() => {
      expect(
        target
          ?.querySelector(".atlas-watchlist__context-swatch.is-selected")
          ?.getAttribute("aria-label"),
      ).toBe("Red flag");
    });

    const buttons = [
      ...target.querySelectorAll<HTMLButtonElement>(".atlas-watchlist__context-item"),
    ];
    buttons.find((button) => button.textContent.includes("to watchlist"))?.click();
    await tick();

    const checks = [
      ...target.querySelectorAll<HTMLInputElement>(".atlas-watchlist__context-check input"),
    ];
    expect(checks).toHaveLength(2);
    expect(checks[0]?.checked).toBe(true);
    expect(checks[1]?.checked).toBe(false);

    checks[1]?.click();
    await vi.waitFor(() => expect(onAddToList).toHaveBeenCalledWith("b"));
    await vi.waitFor(() => expect(checks[0]?.disabled).toBe(false));

    checks[0]?.click();
    await vi.waitFor(() => expect(onRemoveFromList).toHaveBeenCalledWith("a"));

    const focusButton = target.querySelector<HTMLButtonElement>(
      ".atlas-watchlist__context-flyout .atlas-watchlist__context-item",
    );
    expect(focusButton?.textContent.trim()).toBe("Focus");
    await vi.waitFor(() => expect(focusButton?.disabled).toBe(false));
    focusButton?.click();
    await tick();
    expect(onFocus).toHaveBeenCalledTimes(1);

    buttons.find((button) => button.textContent.trim() === "Add a section")?.click();
    expect(onAddSection).toHaveBeenCalledTimes(1);

    buttons.find((button) => button.textContent.trim() === "Add symbol")?.click();
    expect(onAddSymbol).toHaveBeenCalledTimes(1);

    target.querySelector<HTMLButtonElement>(".atlas-watchlist__context-item.is-danger")?.click();
    expect(onDelete).toHaveBeenCalledTimes(1);

    const createList = [
      ...target.querySelectorAll<HTMLButtonElement>(
        ".atlas-watchlist__context-flyout .atlas-watchlist__context-item",
      ),
    ].find((button) => button.textContent.includes("Create new list"));
    createList?.click();
    expect(onCreateList).toHaveBeenCalledTimes(1);
  });
});
