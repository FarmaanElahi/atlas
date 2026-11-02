import { mount, tick, unmount } from "svelte";
import type { ComponentProps } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import WatchlistHeader from "./WatchlistHeader.svelte";

type Component = ReturnType<typeof mount>;

let component: Component | undefined;
let target: HTMLDivElement | undefined;

type Props = ComponentProps<typeof WatchlistHeader>;

function render(props: Props): HTMLDivElement {
  target = document.createElement("div");
  document.body.append(target);
  component = mount(WatchlistHeader, { target, props });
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
    a: { id: "a", title: "A", kind: "host" },
    b: { id: "b", title: "B", kind: "host" },
  } as const;

  it("selects a list from the menu", () => {
    const onSelect = vi.fn();
    const root = render({
      title: "A",
      lists,
      activeId: "a",
      favorites: [],
      menuOpen: true,
      overflowOpen: false,
      columns: { last: true, change: true, changePercent: true, turnover: true },
      disabled: false,
      addSymbolDisabled: false,
      onToggle: vi.fn(),
      onToggleOverflow: vi.fn(),
      onToggleColumn: vi.fn(),
      onSelect,
      onToggleFavorite: vi.fn(),
      onAddSymbol: vi.fn(),
      onAddList: vi.fn(),
      onAddCombo: vi.fn(),
      onAddSection: vi.fn(),
      onRenameList: vi.fn(),
      onDeleteList: vi.fn(),
      onEditCombo: vi.fn(),
      onDeleteCombo: vi.fn(),
      onClose: vi.fn(),
    });

    const items = [...root.querySelectorAll<HTMLButtonElement>(".atlas-watchlist__menu-item")];
    items[1]?.click();

    expect(onSelect).toHaveBeenCalledWith("b");
  });

  it("moves focus through the menu with arrow, Home, and End keys", async () => {
    const root = render({
      title: "A",
      lists,
      activeId: "a",
      favorites: [],
      menuOpen: true,
      overflowOpen: false,
      columns: { last: true, change: true, changePercent: true, turnover: true },
      disabled: false,
      addSymbolDisabled: false,
      onToggle: vi.fn(),
      onToggleOverflow: vi.fn(),
      onToggleColumn: vi.fn(),
      onSelect: vi.fn(),
      onToggleFavorite: vi.fn(),
      onAddSymbol: vi.fn(),
      onAddList: vi.fn(),
      onAddCombo: vi.fn(),
      onAddSection: vi.fn(),
      onRenameList: vi.fn(),
      onDeleteList: vi.fn(),
      onEditCombo: vi.fn(),
      onDeleteCombo: vi.fn(),
      onClose: vi.fn(),
    });

    await tick();
    await tick();
    const items = [...root.querySelectorAll<HTMLButtonElement>(".atlas-watchlist__menu-item")];
    expect(root.ownerDocument.activeElement).toBe(items[0]);

    const menu = root.querySelector<HTMLElement>(".atlas-watchlist__menu");
    const press = (key: string) =>
      menu?.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));

    press("ArrowDown");
    expect(root.ownerDocument.activeElement).toBe(items[1]);

    press("ArrowUp");
    expect(root.ownerDocument.activeElement).toBe(items[0]);

    press("End");
    expect(root.ownerDocument.activeElement).toBe(items[1]);

    press("Home");
    expect(root.ownerDocument.activeElement).toBe(items[0]);
  });

  it("disables add-symbol for read-only combos with an explanation", () => {
    const root = render({
      title: "Combo",
      lists,
      activeId: "a",
      favorites: [],
      menuOpen: false,
      overflowOpen: false,
      columns: { last: true, change: true, changePercent: true, turnover: true },
      disabled: false,
      addSymbolDisabled: true,
      onToggle: vi.fn(),
      onToggleOverflow: vi.fn(),
      onToggleColumn: vi.fn(),
      onSelect: vi.fn(),
      onToggleFavorite: vi.fn(),
      onAddSymbol: vi.fn(),
      onAddList: vi.fn(),
      onAddCombo: vi.fn(),
      onAddSection: vi.fn(),
      onRenameList: vi.fn(),
      onDeleteList: vi.fn(),
      onEditCombo: vi.fn(),
      onDeleteCombo: vi.fn(),
      onClose: vi.fn(),
    });

    const button = root.querySelector<HTMLButtonElement>('[aria-label="Combos are read-only"]');
    expect(button?.disabled).toBe(true);
    expect(button?.title).toBe("Combos are read-only");
  });

  it("toggles the overflow menu", () => {
    const onToggleOverflow = vi.fn();
    const root = render({
      title: "A",
      lists,
      activeId: "a",
      favorites: [],
      menuOpen: false,
      overflowOpen: false,
      columns: { last: true, change: true, changePercent: true, turnover: true },
      disabled: false,
      addSymbolDisabled: false,
      onToggle: vi.fn(),
      onToggleOverflow,
      onToggleColumn: vi.fn(),
      onSelect: vi.fn(),
      onToggleFavorite: vi.fn(),
      onAddSymbol: vi.fn(),
      onAddList: vi.fn(),
      onAddCombo: vi.fn(),
      onAddSection: vi.fn(),
      onRenameList: vi.fn(),
      onDeleteList: vi.fn(),
      onEditCombo: vi.fn(),
      onDeleteCombo: vi.fn(),
      onClose: vi.fn(),
    });

    root.querySelector<HTMLButtonElement>(".atlas-watchlist__overflow-button")?.click();
    expect(onToggleOverflow).toHaveBeenCalledTimes(1);
    expect(root.querySelector(".atlas-watchlist__overflow-menu")).toBeNull();
  });

  it("toggles visible columns from the overflow menu", () => {
    const onToggleColumn = vi.fn();
    const root = render({
      title: "A",
      lists,
      activeId: "a",
      favorites: [],
      menuOpen: false,
      overflowOpen: true,
      columns: { last: false, change: true, changePercent: false, turnover: true },
      disabled: false,
      addSymbolDisabled: false,
      onToggle: vi.fn(),
      onToggleOverflow: vi.fn(),
      onToggleColumn,
      onSelect: vi.fn(),
      onToggleFavorite: vi.fn(),
      onAddSymbol: vi.fn(),
      onAddList: vi.fn(),
      onAddCombo: vi.fn(),
      onAddSection: vi.fn(),
      onRenameList: vi.fn(),
      onDeleteList: vi.fn(),
      onEditCombo: vi.fn(),
      onDeleteCombo: vi.fn(),
      onClose: vi.fn(),
    });

    const items = [...root.querySelectorAll<HTMLButtonElement>(".atlas-watchlist__overflow-item")];
    const last = items.find((item) => item.textContent.includes("Last"));
    const change = items.find((item) => item.textContent.includes("Change"));
    expect(last?.getAttribute("aria-checked")).toBe("false");
    expect(change?.getAttribute("aria-checked")).toBe("true");

    last?.click();
    change?.click();
    expect(onToggleColumn).toHaveBeenNthCalledWith(1, "last");
    expect(onToggleColumn).toHaveBeenNthCalledWith(2, "change");
  });

  it("opens add-symbol and overflow actions", () => {
    const onAddSymbol = vi.fn();
    const onAddList = vi.fn();
    const onAddCombo = vi.fn();
    const onAddSection = vi.fn();
    const root = render({
      title: "A",
      lists,
      activeId: "a",
      favorites: [],
      menuOpen: false,
      overflowOpen: true,
      columns: { last: true, change: true, changePercent: true, turnover: true },
      disabled: false,
      addSymbolDisabled: false,
      onToggle: vi.fn(),
      onToggleOverflow: vi.fn(),
      onToggleColumn: vi.fn(),
      onSelect: vi.fn(),
      onToggleFavorite: vi.fn(),
      onAddSymbol,
      onAddList,
      onAddCombo,
      onAddSection,
      onRenameList: vi.fn(),
      onDeleteList: vi.fn(),
      onEditCombo: vi.fn(),
      onDeleteCombo: vi.fn(),
      onClose: vi.fn(),
    });

    root.querySelector<HTMLButtonElement>('[aria-label="Add symbol"]')?.click();
    const items = [...root.querySelectorAll<HTMLButtonElement>(".atlas-watchlist__overflow-item")];
    items.find((item) => item.textContent.trim() === "Add new list")?.click();
    items.find((item) => item.textContent.trim() === "Add combo list")?.click();
    items.find((item) => item.textContent.trim() === "Add section")?.click();

    expect(onAddSymbol).toHaveBeenCalledTimes(1);
    expect(onAddList).toHaveBeenCalledTimes(1);
    expect(onAddCombo).toHaveBeenCalledTimes(1);
    expect(onAddSection).toHaveBeenCalledTimes(1);
  });

  it("toggles a favorite from a menu row", () => {
    const onToggleFavorite = vi.fn();
    const root = render({
      title: "A",
      lists,
      activeId: "a",
      favorites: ["b"],
      menuOpen: true,
      overflowOpen: false,
      columns: { last: true, change: true, changePercent: true, turnover: true },
      disabled: false,
      addSymbolDisabled: false,
      onToggle: vi.fn(),
      onToggleOverflow: vi.fn(),
      onToggleColumn: vi.fn(),
      onSelect: vi.fn(),
      onToggleFavorite,
      onAddSymbol: vi.fn(),
      onAddList: vi.fn(),
      onAddCombo: vi.fn(),
      onAddSection: vi.fn(),
      onRenameList: vi.fn(),
      onDeleteList: vi.fn(),
      onEditCombo: vi.fn(),
      onDeleteCombo: vi.fn(),
      onClose: vi.fn(),
    });

    const favoriteButtons = [
      ...root.querySelectorAll<HTMLButtonElement>(".atlas-watchlist__favorite-toggle"),
    ];
    favoriteButtons[1]?.click();

    expect(onToggleFavorite).toHaveBeenCalledWith("b");
  });

  it("closes the menu on Escape", () => {
    const onClose = vi.fn();
    const root = render({
      title: "A",
      lists,
      activeId: "a",
      favorites: [],
      menuOpen: true,
      overflowOpen: false,
      columns: { last: true, change: true, changePercent: true, turnover: true },
      disabled: false,
      addSymbolDisabled: false,
      onToggle: vi.fn(),
      onToggleOverflow: vi.fn(),
      onToggleColumn: vi.fn(),
      onSelect: vi.fn(),
      onToggleFavorite: vi.fn(),
      onAddSymbol: vi.fn(),
      onAddList: vi.fn(),
      onAddCombo: vi.fn(),
      onAddSection: vi.fn(),
      onRenameList: vi.fn(),
      onDeleteList: vi.fn(),
      onEditCombo: vi.fn(),
      onDeleteCombo: vi.fn(),
      onClose,
    });

    const menu = root.querySelector<HTMLElement>(".atlas-watchlist__menu");
    menu?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
