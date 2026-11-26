import { mount, unmount } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { IpoApi } from "@atlas/core/lib/ipo/ipo";
import type { IpoRow, IpoState } from "@atlas/core/lib/ipo/types";
import Ipo from "./Ipo.svelte";

type Component = ReturnType<typeof mount>;

let component: Component | undefined;
let target: HTMLDivElement | undefined;

const row: IpoRow = {
  key: "NSE:NEW",
  exchange: "NSE",
  tradingSymbol: "NEW",
  company: "New Listing Ltd",
  firstBarTime: 1,
  ipoDate: 1,
  listedAt: "2026-11-10",
  ageDays: 2,
  last: 100,
  change: 1.25,
  valueTraded: 100000,
  listingPerformance: 5.5,
  listingPrice: 116.85,
  offerPrice: 66,
  priceRange: "63 - 67",
  offerPerformance: 12.5,
  issueAmount: 1000000,
  marketCap: 5000000,
  offeredShares: 1000,
};

const secondRow: IpoRow = {
  ...row,
  key: "NSE:SECOND",
  tradingSymbol: "SECOND",
  company: "Second Listing Ltd",
};

function state(rows: IpoRow[]): IpoState {
  return {
    status: "ready",
    range: 7,
    hiddenColumns: [],
    columnWidths: {},
    rows,
    fetchedAt: Date.now(),
    error: null,
  };
}

afterEach(() => {
  if (component) unmount(component);
  target?.remove();
  component = undefined;
  target = undefined;
  delete window.atlasIpo;
});

describe("IPO page", () => {
  it("renders listed IPOs and the range selector", async () => {
    const current = state([row]);
    window.atlasIpo = {
      ready: Promise.resolve(),
      getState: () => current,
      subscribe: (listener: (next: IpoState) => void) => {
        queueMicrotask(() => listener(current));
        return () => {};
      },
      refresh: vi.fn(async () => current),
      setRange: vi.fn(async () => {}),
    } as unknown as IpoApi;

    target = document.createElement("div");
    document.body.append(target);
    component = mount(Ipo, { target });

    await vi.waitFor(() => {
      expect(target?.textContent).toContain("NEW");
    });
    expect(target.textContent).toContain("7D");
    expect(target.textContent).toContain("1 IPO");
    expect(target.querySelector(".atlas-ipo__columns")?.textContent).toContain("Since IPO");
    expect(target.querySelector(".atlas-ipo__row")?.textContent).toContain("+12.50%");
  });

  it("opens the watchlist context menu from a row", async () => {
    const current = state([row]);
    window.atlasIpo = {
      ready: Promise.resolve(),
      getState: () => current,
      subscribe: (listener: (next: IpoState) => void) => {
        queueMicrotask(() => listener(current));
        return () => {};
      },
      refresh: vi.fn(async () => current),
      setRange: vi.fn(async () => {}),
    } as unknown as IpoApi;

    target = document.createElement("div");
    document.body.append(target);
    component = mount(Ipo, { target });

    await vi.waitFor(() => {
      expect(target?.querySelector(".atlas-ipo__row")).not.toBeNull();
    });
    target
      .querySelector<HTMLButtonElement>(".atlas-ipo__row")
      ?.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: 100, clientY: 100 }));

    await vi.waitFor(() => {
      expect(target?.querySelector('[data-slot="menu-content"]')).not.toBeNull();
    });
    expect(target.textContent).toContain("Flag NEW");
    expect(target.querySelectorAll(".atlas-watchlist__context-swatch")).toHaveLength(7);
    expect(target.textContent).not.toContain("Clear flag");
  });

  it("moves row focus with keyboard navigation", async () => {
    const current = state([row, secondRow]);
    window.atlasIpo = {
      ready: Promise.resolve(),
      getState: () => current,
      subscribe: (listener: (next: IpoState) => void) => {
        queueMicrotask(() => listener(current));
        return () => {};
      },
      refresh: vi.fn(async () => current),
      setRange: vi.fn(async () => {}),
    } as unknown as IpoApi;

    target = document.createElement("div");
    document.body.append(target);
    component = mount(Ipo, { target });

    await vi.waitFor(() => {
      expect(target?.querySelectorAll(".atlas-ipo__row")).toHaveLength(2);
    });

    const rows = [...target.querySelectorAll<HTMLButtonElement>(".atlas-ipo__row")];
    rows[0]?.focus();
    rows[0]?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));

    expect(target.ownerDocument.activeElement).toBe(rows[1]);
  });
});
