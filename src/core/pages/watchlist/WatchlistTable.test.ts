import { mount, unmount } from "svelte";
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
      showLogos: true,
      showQuotes: true,
      canDeleteSymbols: true,
      onDeleteSymbol: vi.fn(),
      onSelectSymbol: vi.fn(),
      onContextMenu: vi.fn(),
      onToggleSection: vi.fn(),
      ...overrides,
    };
  }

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

  it("deletes a focused row with Delete or the row trash action", () => {
    const onDeleteSymbol = vi.fn();
    const root = render(props({ onDeleteSymbol }));

    const row = root.querySelector<HTMLButtonElement>(".atlas-watchlist__row");
    row?.focus();
    row?.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true }));
    expect(onDeleteSymbol).toHaveBeenCalledWith("A");

    root.querySelector<HTMLButtonElement>(".atlas-watchlist__row-delete")?.click();
    expect(onDeleteSymbol).toHaveBeenLastCalledWith("A");
  });

  it("shows the no-active state", () => {
    const root = render(props({ status: "no-active", rows: [] }));

    expect(root.textContent).toContain("No active watchlist.");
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
