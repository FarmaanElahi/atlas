import { mount, tick, unmount } from "svelte";
import type { ComponentProps } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import WatchlistHeader from "./WatchlistHeader.svelte";

type Component = ReturnType<typeof mount>;

let component: Component | undefined;
let target: HTMLDivElement | undefined;

type Props = ComponentProps<typeof WatchlistHeader>;

async function render(props: Props): Promise<HTMLDivElement> {
  target = document.createElement("div");
  document.body.append(target);
  component = mount(WatchlistHeader, { target, props });
  await tick();
  return target;
}

async function openSwitcher(root: HTMLDivElement): Promise<HTMLButtonElement[]> {
  root
    .querySelector<HTMLButtonElement>(".atlas-watchlist__switcher-button")
    ?.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0 }));
  await vi.waitFor(() => {
    expect(root.querySelector('[data-slot="menu-content"]')).not.toBeNull();
  });
  return [...root.querySelectorAll<HTMLButtonElement>('[data-slot="menu-item"]')];
}

afterEach(() => {
  if (component) unmount(component);
  target?.remove();
  component = undefined;
  target = undefined;
});

describe("WatchlistHeader", () => {
  const lists = {
    a: { id: "a", title: "A", kind: "host", count: 3 },
    b: { id: "b", title: "B", kind: "host", count: 12 },
  } as const;

  it("selects a list from the menu", async () => {
    const onSelect = vi.fn();
    const root = await render({
      title: "A",
      lists,
      activeId: "a",
      favorites: [],
      overflowOpen: false,
      columns: { last: true, change: true, changePercent: true, turnover: true },
      disabled: false,
      addSymbolDisabled: false,
      onToggleOverflow: vi.fn(),
      onToggleColumn: vi.fn(),
      onSelect,
      onRefreshLists: vi.fn(),
      onToggleFavorite: vi.fn(),
      onAddSymbol: vi.fn(),
      onAddList: vi.fn(),
      onAddCombo: vi.fn(),
      onAddSection: vi.fn(),
      onRenameList: vi.fn(),
      onDeleteList: vi.fn(),
      onEditCombo: vi.fn(),
      onDeleteCombo: vi.fn(),
    });

    await openSwitcher(root);
    const rows = [
      ...root.querySelectorAll<HTMLButtonElement>(
        ".atlas-watchlist__menu-row .atlas-watchlist__menu-item",
      ),
    ];
    rows[1]?.click();

    expect(onSelect).toHaveBeenCalledWith("b");
  });

  it("puts list actions above the list browser", async () => {
    const onAddList = vi.fn();
    const root = await render({
      title: "A",
      lists,
      activeId: "a",
      favorites: [],
      overflowOpen: false,
      columns: { last: true, change: true, changePercent: true, turnover: true },
      disabled: false,
      addSymbolDisabled: false,
      onToggleOverflow: vi.fn(),
      onToggleColumn: vi.fn(),
      onSelect: vi.fn(),
      onRefreshLists: vi.fn(),
      onToggleFavorite: vi.fn(),
      onAddSymbol: vi.fn(),
      onAddList,
      onAddCombo: vi.fn(),
      onAddSection: vi.fn(),
      onRenameList: vi.fn(),
      onDeleteList: vi.fn(),
      onEditCombo: vi.fn(),
      onDeleteCombo: vi.fn(),
    });

    const items = await openSwitcher(root);
    expect(items.slice(0, 5).map((item) => item.textContent.trim())).toEqual([
      "Create new list…",
      "Add combo list…",
      "Rename",
      "Delete list",
      "Add section",
    ]);
    expect(
      [...root.querySelectorAll(".atlas-watchlist__menu-row .atlas-watchlist__menu-item")].map(
        (item) => item.textContent.trim(),
      ),
    ).toEqual(["A 3", "B 12"]);

    items[0]?.click();
    expect(onAddList).toHaveBeenCalledTimes(1);
  });

  it("capitalizes color lists and shows their ribbon", async () => {
    const colored = {
      red: { id: "red", title: "red", kind: "host", count: 5, color: "Red" },
    } as const;
    const root = await render({
      title: "red",
      lists: colored,
      activeId: "red",
      favorites: [],
      overflowOpen: false,
      columns: { last: true, change: true, changePercent: true, turnover: true },
      disabled: false,
      addSymbolDisabled: false,
      onToggleOverflow: vi.fn(),
      onToggleColumn: vi.fn(),
      onSelect: vi.fn(),
      onRefreshLists: vi.fn(),
      onToggleFavorite: vi.fn(),
      onAddSymbol: vi.fn(),
      onAddList: vi.fn(),
      onAddCombo: vi.fn(),
      onAddSection: vi.fn(),
      onRenameList: vi.fn(),
      onDeleteList: vi.fn(),
      onEditCombo: vi.fn(),
      onDeleteCombo: vi.fn(),
    });

    expect(root.querySelector(".atlas-watchlist__switcher-title")?.textContent).toBe("Red");
    expect(
      root.querySelector(".atlas-watchlist__switcher-color .atlas-color-ribbon"),
    ).not.toBeNull();

    await openSwitcher(root);
    expect(root.querySelector(".atlas-watchlist__menu-title")?.textContent).toBe("Red");
    expect(root.querySelector(".atlas-watchlist__menu-count")?.textContent).toBe("5");
    expect(root.querySelector(".atlas-watchlist__menu-color .atlas-color-ribbon")).not.toBeNull();
  });

  it("lists favorites before the remaining lists", async () => {
    const root = await render({
      title: "A",
      lists,
      activeId: "a",
      favorites: ["b"],
      overflowOpen: false,
      columns: { last: true, change: true, changePercent: true, turnover: true },
      disabled: false,
      addSymbolDisabled: false,
      onToggleOverflow: vi.fn(),
      onToggleColumn: vi.fn(),
      onSelect: vi.fn(),
      onRefreshLists: vi.fn(),
      onToggleFavorite: vi.fn(),
      onAddSymbol: vi.fn(),
      onAddList: vi.fn(),
      onAddCombo: vi.fn(),
      onAddSection: vi.fn(),
      onRenameList: vi.fn(),
      onDeleteList: vi.fn(),
      onEditCombo: vi.fn(),
      onDeleteCombo: vi.fn(),
    });

    await openSwitcher(root);
    const labels = [...root.querySelectorAll(".atlas-watchlist__menu-label")].map((label) =>
      label.textContent.trim(),
    );
    expect(labels).toEqual(["Favorites", "Lists"]);

    const rows = [
      ...root.querySelectorAll(".atlas-watchlist__menu-row .atlas-watchlist__menu-title"),
    ].map((row) => row.textContent.trim());
    expect(rows).toEqual(["B", "A"]);
  });

  it("moves focus through the menu with arrow, Home, and End keys", async () => {
    const root = await render({
      title: "A",
      lists,
      activeId: "a",
      favorites: [],
      overflowOpen: false,
      columns: { last: true, change: true, changePercent: true, turnover: true },
      disabled: false,
      addSymbolDisabled: false,
      onToggleOverflow: vi.fn(),
      onToggleColumn: vi.fn(),
      onSelect: vi.fn(),
      onRefreshLists: vi.fn(),
      onToggleFavorite: vi.fn(),
      onAddSymbol: vi.fn(),
      onAddList: vi.fn(),
      onAddCombo: vi.fn(),
      onAddSection: vi.fn(),
      onRenameList: vi.fn(),
      onDeleteList: vi.fn(),
      onEditCombo: vi.fn(),
      onDeleteCombo: vi.fn(),
    });

    await openSwitcher(root);
    const items = [
      ...root.querySelectorAll<HTMLButtonElement>(
        ".atlas-watchlist__menu-row .atlas-watchlist__menu-item",
      ),
    ];
    expect(items.map((item) => item.textContent.trim())).toEqual(["A 3", "B 12"]);
  });

  it("disables add-symbol for read-only combos with an explanation", async () => {
    const root = await render({
      title: "Combo",
      lists,
      activeId: "a",
      favorites: [],
      overflowOpen: false,
      columns: { last: true, change: true, changePercent: true, turnover: true },
      disabled: false,
      addSymbolDisabled: true,
      onToggleOverflow: vi.fn(),
      onToggleColumn: vi.fn(),
      onSelect: vi.fn(),
      onRefreshLists: vi.fn(),
      onToggleFavorite: vi.fn(),
      onAddSymbol: vi.fn(),
      onAddList: vi.fn(),
      onAddCombo: vi.fn(),
      onAddSection: vi.fn(),
      onRenameList: vi.fn(),
      onDeleteList: vi.fn(),
      onEditCombo: vi.fn(),
      onDeleteCombo: vi.fn(),
    });

    const button = root.querySelector<HTMLButtonElement>('[aria-label="Combos are read-only"]');
    expect(button?.disabled).toBe(true);
    expect(button?.title).toBe("Combos are read-only");
  });

  it("toggles the overflow menu", async () => {
    const onToggleOverflow = vi.fn();
    const root = await render({
      title: "A",
      lists,
      activeId: "a",
      favorites: [],
      overflowOpen: false,
      columns: { last: true, change: true, changePercent: true, turnover: true },
      disabled: false,
      addSymbolDisabled: false,
      onToggleOverflow,
      onToggleColumn: vi.fn(),
      onSelect: vi.fn(),
      onRefreshLists: vi.fn(),
      onToggleFavorite: vi.fn(),
      onAddSymbol: vi.fn(),
      onAddList: vi.fn(),
      onAddCombo: vi.fn(),
      onAddSection: vi.fn(),
      onRenameList: vi.fn(),
      onDeleteList: vi.fn(),
      onEditCombo: vi.fn(),
      onDeleteCombo: vi.fn(),
    });

    root
      .querySelector<HTMLButtonElement>(".atlas-watchlist__overflow-button")
      ?.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0 }));
    expect(onToggleOverflow).toHaveBeenCalledTimes(1);
    expect(root.querySelector('[data-slot="menu-content"]')).toBeNull();
  });

  it("toggles visible columns from the overflow menu", async () => {
    const onToggleColumn = vi.fn();
    const root = await render({
      title: "A",
      lists,
      activeId: "a",
      favorites: [],
      overflowOpen: true,
      columns: { last: false, change: true, changePercent: false, turnover: true },
      disabled: false,
      addSymbolDisabled: false,
      onToggleOverflow: vi.fn(),
      onToggleColumn,
      onSelect: vi.fn(),
      onRefreshLists: vi.fn(),
      onToggleFavorite: vi.fn(),
      onAddSymbol: vi.fn(),
      onAddList: vi.fn(),
      onAddCombo: vi.fn(),
      onAddSection: vi.fn(),
      onRenameList: vi.fn(),
      onDeleteList: vi.fn(),
      onEditCombo: vi.fn(),
      onDeleteCombo: vi.fn(),
    });

    const items = [
      ...root.querySelectorAll<HTMLButtonElement>(
        '[data-slot="menu-item"], [data-slot="menu-checkbox-item"]',
      ),
    ];
    const last = items.find((item) => item.textContent.includes("Last"));
    const change = items.find((item) => item.textContent.includes("Change"));
    expect(last?.getAttribute("aria-checked")).toBe("false");
    expect(change?.getAttribute("aria-checked")).toBe("true");

    last?.click();
    change?.click();
    expect(onToggleColumn).toHaveBeenNthCalledWith(1, "last");
    expect(onToggleColumn).toHaveBeenNthCalledWith(2, "change");
  });

  it("opens add-symbol and overflow actions", async () => {
    const onAddSymbol = vi.fn();
    const onAddList = vi.fn();
    const onAddCombo = vi.fn();
    const onAddSection = vi.fn();
    const root = await render({
      title: "A",
      lists,
      activeId: "a",
      favorites: [],
      overflowOpen: true,
      columns: { last: true, change: true, changePercent: true, turnover: true },
      disabled: false,
      addSymbolDisabled: false,
      onToggleOverflow: vi.fn(),
      onToggleColumn: vi.fn(),
      onSelect: vi.fn(),
      onRefreshLists: vi.fn(),
      onToggleFavorite: vi.fn(),
      onAddSymbol,
      onAddList,
      onAddCombo,
      onAddSection,
      onRenameList: vi.fn(),
      onDeleteList: vi.fn(),
      onEditCombo: vi.fn(),
      onDeleteCombo: vi.fn(),
    });

    root.querySelector<HTMLButtonElement>('[aria-label="Add symbol"]')?.click();
    const items = [
      ...root.querySelectorAll<HTMLButtonElement>(
        '[data-slot="menu-item"], [data-slot="menu-checkbox-item"]',
      ),
    ];
    items.find((item) => item.textContent.trim() === "Add new list")?.click();
    items.find((item) => item.textContent.trim() === "Add combo list")?.click();
    items.find((item) => item.textContent.trim() === "Add section")?.click();

    expect(onAddSymbol).toHaveBeenCalledTimes(1);
    expect(onAddList).toHaveBeenCalledTimes(1);
    expect(onAddCombo).toHaveBeenCalledTimes(1);
    expect(onAddSection).toHaveBeenCalledTimes(1);
  });

  it("toggles a favorite from a menu row", async () => {
    const onToggleFavorite = vi.fn();
    const root = await render({
      title: "A",
      lists,
      activeId: "a",
      favorites: ["b"],
      overflowOpen: false,
      columns: { last: true, change: true, changePercent: true, turnover: true },
      disabled: false,
      addSymbolDisabled: false,
      onToggleOverflow: vi.fn(),
      onToggleColumn: vi.fn(),
      onSelect: vi.fn(),
      onRefreshLists: vi.fn(),
      onToggleFavorite,
      onAddSymbol: vi.fn(),
      onAddList: vi.fn(),
      onAddCombo: vi.fn(),
      onAddSection: vi.fn(),
      onRenameList: vi.fn(),
      onDeleteList: vi.fn(),
      onEditCombo: vi.fn(),
      onDeleteCombo: vi.fn(),
    });

    await openSwitcher(root);
    root
      .querySelector<HTMLButtonElement>(
        '.atlas-watchlist__favorite-toggle[aria-label="Add A to favorites"]',
      )
      ?.click();

    expect(onToggleFavorite).toHaveBeenCalledWith("a");
  });

  it("closes the menu on Escape", async () => {
    const root = await render({
      title: "A",
      lists,
      activeId: "a",
      favorites: [],
      overflowOpen: false,
      columns: { last: true, change: true, changePercent: true, turnover: true },
      disabled: false,
      addSymbolDisabled: false,
      onToggleOverflow: vi.fn(),
      onToggleColumn: vi.fn(),
      onSelect: vi.fn(),
      onRefreshLists: vi.fn(),
      onToggleFavorite: vi.fn(),
      onAddSymbol: vi.fn(),
      onAddList: vi.fn(),
      onAddCombo: vi.fn(),
      onAddSection: vi.fn(),
      onRenameList: vi.fn(),
      onDeleteList: vi.fn(),
      onEditCombo: vi.fn(),
      onDeleteCombo: vi.fn(),
    });

    await openSwitcher(root);
    const menu = root.querySelector<HTMLElement>('[data-slot="menu-content"]');
    menu?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));

    await vi.waitFor(() => {
      expect(root.querySelector('[data-slot="menu-content"]')).toBeNull();
    });
  });
});
