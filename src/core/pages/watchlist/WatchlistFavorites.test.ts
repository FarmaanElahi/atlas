import { mount, unmount } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ListSummary } from "@atlas/core/lib/watchlist/watchlist";
import WatchlistFavorites from "./WatchlistFavorites.svelte";

type Component = ReturnType<typeof mount>;

let component: Component | undefined;
let target: HTMLDivElement | undefined;

afterEach(() => {
  if (component) unmount(component);
  target?.remove();
  component = undefined;
  target = undefined;
});

describe("WatchlistFavorites", () => {
  it("shows a title initial or color ribbon in a circular chip", () => {
    const onSelect = vi.fn();
    const lists: Record<string, ListSummary> = {
      a: { id: "a", title: "🚀 Launch", kind: "host" },
      b: { id: "b", title: "red", kind: "host", color: "Red" },
    };

    target = document.createElement("div");
    document.body.append(target);
    component = mount(WatchlistFavorites, {
      target,
      props: { lists, favorites: ["a", "b"], activeId: "a", onSelect },
    });

    const chips = [...target.querySelectorAll<HTMLButtonElement>(".atlas-watchlist__favorite")];
    expect(chips).toHaveLength(2);
    expect(chips[0]?.textContent.trim()).toBe("🚀");
    expect(chips[1]?.querySelector(".atlas-color-ribbon")).not.toBeNull();
    expect(chips[1]?.textContent.trim()).toBe("");
    expect(chips[0]?.querySelector(".atlas-watchlist__favorite-title")).toBeNull();

    chips[1]?.click();
    expect(onSelect).toHaveBeenCalledWith("b");
  });
});
