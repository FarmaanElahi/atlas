import { mount, tick, unmount } from "svelte";
import type { ComponentProps } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import WatchlistTable from "./WatchlistTable.svelte";
import type { WatchlistRow } from "./types";

type Component = ReturnType<typeof mount>;

let component: Component | undefined;
let target: HTMLDivElement | undefined;

type Props = ComponentProps<typeof WatchlistTable>;

function render(props: Props): HTMLDivElement {
  target = document.createElement("div");
  document.body.append(target);
  component = mount(WatchlistTable, { target, props });
  return target;
}

afterEach(() => {
  if (component) unmount(component);
  target?.remove();
  component = undefined;
  target = undefined;
});

describe("WatchlistTable", () => {
  const rows: WatchlistRow[] = [
    { kind: "symbol", key: "0:A", symbol: "A", hidden: false },
    { kind: "symbol", key: "0:B", symbol: "B", hidden: false },
  ];

  function props(overrides: Partial<Props> = {}): Props {
    return {
      status: "ready",
      error: "",
      rows,
      activeSymbol: null,
      colors: new Map(),
      halalStatuses: {},
      earningsDates: {},
      columns: { last: true, change: true, changePercent: true, turnover: true },
      columnWidths: {
        symbol: 95,
        last: 54,
        change: 44,
        changePercent: 44,
        turnover: 49,
      },
      sort: null,
      canSort: true,
      canRestore: false,
      canAddSymbol: true,
      canDeleteSymbols: true,
      onDeleteSymbol: vi.fn(),
      onSelectSymbol: vi.fn(),
      onColumnWidthsChange: vi.fn(),
      onSort: vi.fn(),
      onRestoreSort: vi.fn(),
      onAddSymbol: vi.fn(),
      onDeleteSection: vi.fn(),
      onToggleSection: vi.fn(),
      ...overrides,
    };
  }

  it("renders the halal status dot for a row", () => {
    const root = render(
      props({
        halalStatuses: {
          A: {
            symbol: "A",
            name: "A Ltd",
            status: "halal",
            verified: true,
            agency: "Zamzam Capital",
            source: "https://screener.zamzam-capital.com/",
            reason: null,
            checkedAt: 0,
          },
        },
      }),
    );

    const dot = root.querySelector<HTMLElement>(".atlas-halal-dot");
    expect(dot?.dataset.status).toBe("halal");
    expect(dot?.title).toBe("");
  });

  it("moves to the next row and selects it on ArrowDown", () => {
    const onSelectSymbol = vi.fn();
    const root = render(props({ onSelectSymbol }));

    const buttons = [...root.querySelectorAll<HTMLButtonElement>(".atlas-watchlist__row")];
    buttons[0]?.focus();
    buttons[0]?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));

    expect(onSelectSymbol).toHaveBeenCalledWith("B");
    expect(root.ownerDocument.activeElement).toBe(buttons[1]);
  });

  it("renders duplicate section titles and duplicate symbols without duplicate keys", () => {
    const duplicateRows: WatchlistRow[] = [
      { kind: "section", key: "0:Index", title: "Index", collapsed: false },
      { kind: "symbol", key: "0:A", symbol: "A", hidden: false },
      { kind: "section", key: "1:Index", title: "Index", collapsed: false },
      { kind: "symbol", key: "1:A", symbol: "A", hidden: false },
    ];

    const root = render(props({ rows: duplicateRows }));

    expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(2);
    expect(root.querySelectorAll(".atlas-watchlist__section")).toHaveLength(2);
  });

  it("deletes a focused row with Delete, Backspace, or the row trash action", () => {
    const onDeleteSymbol = vi.fn();
    const root = render(props({ onDeleteSymbol }));

    const row = root.querySelector<HTMLButtonElement>(".atlas-watchlist__row");
    row?.focus();
    row?.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true }));
    expect(onDeleteSymbol).toHaveBeenCalledWith("A");

    onDeleteSymbol.mockClear();
    row?.dispatchEvent(new KeyboardEvent("keydown", { key: "Backspace", bubbles: true }));
    expect(onDeleteSymbol).toHaveBeenCalledWith("A");

    root.querySelector<HTMLButtonElement>(".atlas-watchlist__row-delete")?.click();
    expect(onDeleteSymbol).toHaveBeenLastCalledWith("A");
  });

  it("reports color sort clicks from the header ribbon", () => {
    const onSort = vi.fn();
    const root = render(props({ onSort }));

    const colorSort = root.querySelector<HTMLButtonElement>('[aria-label="Sort by color"]');
    colorSort?.click();
    expect(onSort).toHaveBeenCalledWith("color");
    expect(colorSort?.classList.contains("is-active")).toBe(false);

    if (component) unmount(component);
    component = undefined;
    target?.remove();
    target = undefined;

    const activeRoot = render(props({ sort: { key: "color", direction: "asc" }, onSort }));
    expect(
      activeRoot
        .querySelector<HTMLButtonElement>('[aria-label="Sort by color"]')
        ?.classList.contains("is-active"),
    ).toBe(true);
    expect(activeRoot.querySelector(".atlas-watchlist__color-sort-arrow")?.textContent).toBe("↑");
  });

  it("reports header sort clicks and shows the direction arrow", () => {
    const onSort = vi.fn();
    const root = render(props({ onSort }));
    root.querySelector<HTMLButtonElement>('[aria-label="Sort by Last"]')?.click();
    expect(onSort).toHaveBeenCalledWith("last");

    if (component) unmount(component);
    component = undefined;
    target?.remove();
    target = undefined;

    const sortedRoot = render(props({ sort: { key: "last", direction: "asc" } }));
    expect(sortedRoot.querySelector(".atlas-watchlist__sort-arrow")?.textContent).toBe("↑");
  });

  it("offers a restore control after sorting", () => {
    const onRestoreSort = vi.fn();
    const root = render(
      props({
        sort: { key: "last", direction: "asc" },
        canRestore: true,
        onRestoreSort,
      }),
    );

    root.querySelector<HTMLButtonElement>('[aria-label="Restore watchlist order"]')?.click();
    expect(onRestoreSort).toHaveBeenCalledTimes(1);
  });

  it("deletes a section from its hover action or Delete key", async () => {
    const onDeleteSection = vi.fn();
    const sectionRows: WatchlistRow[] = [
      { kind: "section", key: "0:First", title: "First", collapsed: false },
      { kind: "symbol", key: "0:A", symbol: "A", hidden: false },
    ];
    const root = render(props({ rows: sectionRows, onDeleteSection }));
    // ui-sdk binds its listeners through attachments on the next tick.
    await tick();

    const section = root.querySelector<HTMLButtonElement>(".atlas-watchlist__section");
    section?.focus();
    section?.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true }));
    expect(onDeleteSection).toHaveBeenCalledWith("0:First");

    root
      .querySelector<HTMLButtonElement>(
        ".atlas-watchlist__section-wrap .atlas-watchlist__row-delete",
      )
      ?.click();
    expect(onDeleteSection).toHaveBeenLastCalledWith("0:First");
  });

  it("opens add-symbol from the empty state", async () => {
    const onAddSymbol = vi.fn();
    const root = render(props({ rows: [], onAddSymbol }));
    // ui-sdk binds button presses through attachments on the next tick.
    await tick();

    root.querySelector<HTMLButtonElement>(".atlas-watchlist__empty-action")?.click();
    expect(onAddSymbol).toHaveBeenCalledTimes(1);
  });

  it("shows the no-active state", () => {
    const root = render(props({ status: "no-active", rows: [] }));

    expect(root.textContent).toContain("No active watchlist.");
  });

  it("resizes a column boundary and reports the new widths", () => {
    const onColumnWidthsChange = vi.fn();
    const root = render(props({ onColumnWidthsChange }));
    const cells = [
      ...root.querySelectorAll<HTMLElement>(".atlas-watchlist__columns .atlas-watchlist__column"),
    ];
    const widths = [160, 58, 52, 50, 60];

    for (const [index, cell] of cells.entries()) {
      cell.getBoundingClientRect = () => ({ width: widths[index] ?? 0 }) as DOMRect;
    }

    const resizer = root.querySelector<HTMLButtonElement>(".atlas-watchlist__column-resizer");
    resizer?.dispatchEvent(
      new MouseEvent("pointerdown", { bubbles: true, cancelable: true, clientX: 100 }),
    );
    document.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, clientX: 105 }));
    document.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, clientX: 110 }));
    expect(onColumnWidthsChange).not.toHaveBeenCalled();
    document.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));

    // The price column keeps its 76px floor, so the symbol takes the rest.
    expect(onColumnWidthsChange).toHaveBeenCalledWith({
      symbol: 142,
      last: 76,
      change: 52,
      changePercent: 50,
      turnover: 60,
    });
  });

  it("does not select a row for an unrelated key", () => {
    const onSelectSymbol = vi.fn();
    const root = render(props({ onSelectSymbol }));

    const first = root.querySelector<HTMLButtonElement>(".atlas-watchlist__row");
    first?.focus();
    first?.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true }));

    expect(onSelectSymbol).not.toHaveBeenCalled();
  });
});
