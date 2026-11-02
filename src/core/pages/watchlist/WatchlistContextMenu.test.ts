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
  it("shows list membership and adds to another list", async () => {
    const onAddToList = vi.fn(async () => {});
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
        onDelete,
        onClose: vi.fn(),
      },
    });

    const buttons = [
      ...target.querySelectorAll<HTMLButtonElement>(".atlas-watchlist__context-item"),
    ];
    buttons.find((button) => button.textContent.includes("Add to a watch list"))?.click();
    await tick();

    const listButtons = [
      ...target.querySelectorAll<HTMLButtonElement>(
        ".atlas-watchlist__context-list-menu .atlas-watchlist__context-item",
      ),
    ];
    expect(listButtons).toHaveLength(2);
    expect(listButtons[0]?.textContent).toContain("✓");
    expect(listButtons[1]?.textContent).not.toContain("✓");

    listButtons[1]?.click();
    await vi.waitFor(() => expect(onAddToList).toHaveBeenCalledWith("b"));
    await tick();

    target.querySelector<HTMLButtonElement>(".atlas-watchlist__context-item.is-danger")?.click();
    expect(onDelete).toHaveBeenCalledTimes(1);
  });
});
