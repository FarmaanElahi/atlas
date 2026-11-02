import { mount, tick, unmount } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import WatchlistHeader from "./WatchlistHeader.svelte";

type Component = ReturnType<typeof mount>;

let component: Component | undefined;
let target: HTMLDivElement | undefined;

function render(props: Record<string, unknown>): HTMLDivElement {
  target = document.createElement("div");
  document.body.append(target);
  component = mount(WatchlistHeader, { target, props: props as any });
  return target;
}

afterEach(() => {
  if (component) unmount(component);
  target?.remove();
  component = undefined;
  target = undefined;
});

describe("WatchlistHeader", () => {
  const lists = {
    a: { id: "a", title: "A", kind: "host" as const },
    b: { id: "b", title: "B", kind: "host" as const },
  };

  it("selects a list from the menu", () => {
    const onSelect = vi.fn();
    const root = render({
      title: "A",
      lists,
      activeId: "a",
      menuOpen: true,
      disabled: false,
      onToggle: vi.fn(),
      onSelect,
      onClose: vi.fn(),
    });

    const items = [...root.querySelectorAll<HTMLButtonElement>(".atlas-watchlist__menu-item")];
    items[1]?.click();

    expect(onSelect).toHaveBeenCalledWith("b");
  });

  it("moves focus through the menu with ArrowDown", async () => {
    const root = render({
      title: "A",
      lists,
      activeId: "a",
      menuOpen: true,
      disabled: false,
      onToggle: vi.fn(),
      onSelect: vi.fn(),
      onClose: vi.fn(),
    });

    await tick();
    await tick();
    const items = [...root.querySelectorAll<HTMLButtonElement>(".atlas-watchlist__menu-item")];
    expect(root.ownerDocument.activeElement).toBe(items[0]);

    const menu = root.querySelector<HTMLElement>(".atlas-watchlist__menu");
    menu?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));

    expect(root.ownerDocument.activeElement).toBe(items[1]);
  });

  it("closes the menu on Escape", () => {
    const onClose = vi.fn();
    const root = render({
      title: "A",
      lists,
      activeId: "a",
      menuOpen: true,
      disabled: false,
      onToggle: vi.fn(),
      onSelect: vi.fn(),
      onClose,
    });

    const menu = root.querySelector<HTMLElement>(".atlas-watchlist__menu");
    menu?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
