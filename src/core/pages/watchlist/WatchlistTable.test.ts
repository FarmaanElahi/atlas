import { mount, unmount } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import WatchlistTable from "./WatchlistTable.svelte";
import type { WatchlistRow } from "./types";

type Component = ReturnType<typeof mount>;

let component: Component | undefined;
let target: HTMLDivElement | undefined;

function render(props: Record<string, unknown>): HTMLDivElement {
  target = document.createElement("div");
  document.body.append(target);
  component = mount(WatchlistTable, { target, props: props as any });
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
    { kind: "symbol", symbol: "A", resolved: null },
    { kind: "symbol", symbol: "B", resolved: null },
  ];

  it("moves to the next row and selects it on ArrowDown", () => {
    const onSelectSymbol = vi.fn();
    const root = render({
      status: "ready",
      error: "",
      rows,
      activeSymbol: null,
      logoFailures: {},
      onSelectSymbol,
      onLogoError: vi.fn(),
      onToggleSection: vi.fn(),
    });

    const buttons = [...root.querySelectorAll<HTMLButtonElement>(".atlas-watchlist__row")];
    buttons[0]?.focus();
    buttons[0]?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));

    expect(onSelectSymbol).toHaveBeenCalledWith("B");
    expect(root.ownerDocument.activeElement).toBe(buttons[1]);
  });

  it("renders duplicate section titles and duplicate symbols without duplicate keys", () => {
    const duplicateRows: WatchlistRow[] = [
      { kind: "section", key: "0:Index", title: "Index", collapsed: false },
      { kind: "symbol", symbol: "A", resolved: null },
      { kind: "section", key: "1:Index", title: "Index", collapsed: false },
      { kind: "symbol", symbol: "A", resolved: null },
    ];

    const root = render({
      status: "ready",
      error: "",
      rows: duplicateRows,
      activeSymbol: null,
      logoFailures: {},
      onSelectSymbol: vi.fn(),
      onLogoError: vi.fn(),
      onToggleSection: vi.fn(),
    });

    expect(root.querySelectorAll(".atlas-watchlist__row")).toHaveLength(2);
    expect(root.querySelectorAll(".atlas-watchlist__section")).toHaveLength(2);
  });

  it("selects a row when the chart symbol matches the resolved ticker", () => {
    const root = render({
      status: "ready",
      error: "",
      rows: [
        {
          kind: "symbol",
          symbol: "123",
          resolved: {
            symbol: "123",
            name: "RELIANCE",
            ticker: "NSE:RELIANCE",
            description: "",
            logoUrl: null,
            resolved: true,
          },
        },
      ],
      activeSymbol: "NSE:RELIANCE",
      logoFailures: {},
      onSelectSymbol: vi.fn(),
      onLogoError: vi.fn(),
      onToggleSection: vi.fn(),
    });

    expect(root.querySelectorAll(".atlas-watchlist__row.is-selected")).toHaveLength(1);
    expect(
      root.querySelector(".atlas-watchlist__row.is-selected")?.getAttribute("aria-current"),
    ).toBe("true");
  });

  it("shows the no-active state", () => {
    const root = render({
      status: "no-active",
      error: "",
      rows: [],
      activeSymbol: null,
      logoFailures: {},
      onSelectSymbol: vi.fn(),
      onLogoError: vi.fn(),
      onToggleSection: vi.fn(),
    });

    expect(root.textContent).toContain("No active watchlist.");
  });

  it("does not select a row for an unrelated key", () => {
    const onSelectSymbol = vi.fn();
    const root = render({
      status: "ready",
      error: "",
      rows,
      activeSymbol: null,
      logoFailures: {},
      onSelectSymbol,
      onLogoError: vi.fn(),
      onToggleSection: vi.fn(),
    });

    const first = root.querySelector<HTMLButtonElement>(".atlas-watchlist__row");
    first?.focus();
    first?.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true }));

    expect(onSelectSymbol).not.toHaveBeenCalled();
  });
});
