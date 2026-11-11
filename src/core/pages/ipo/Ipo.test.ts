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
  offerPrice: 66,
  priceRange: "63 - 67",
  offerPerformance: 12.5,
  issueAmount: 1000000,
  marketCap: 5000000,
  offeredShares: 1000,
};

function state(rows: IpoRow[]): IpoState {
  return {
    status: "ready",
    range: 7,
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
  });
});
