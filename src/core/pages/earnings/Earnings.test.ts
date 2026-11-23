import { mount, unmount } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ChartWidget } from "@atlas/types/chart";
import { addDateKeyDays, istTodayKey } from "@atlas/core/lib/earnings/calendar";
import type { EarningsApi } from "@atlas/core/lib/earnings/earnings";
import type { EarningsEvent, EarningsState, PlatformSymbol } from "@atlas/core/lib/earnings/types";
import type { PlatformSymbolsApi } from "@atlas/core/lib/platform-symbols/platform-symbols";
import type { QuotesApi } from "@atlas/core/lib/quotes/quotes";
import Earnings from "./Earnings.svelte";

type Component = ReturnType<typeof mount>;

let component: Component | undefined;
let target: HTMLDivElement | undefined;

const today = istTodayKey();
const tomorrow = addDateKeyDays(today, 1);
const forward = addDateKeyDays(today, 3);

const reliance: EarningsEvent = {
  exchange: "NSE",
  tradingSymbol: "RELIANCE",
  company: "Reliance Industries Limited",
  dateKey: today,
  status: "scheduled",
  announcedAt: null,
  note: "",
};

const tcs: EarningsEvent = {
  exchange: "NSE",
  tradingSymbol: "TCS",
  company: "Tata Consultancy Services Limited",
  dateKey: tomorrow,
  status: "announced",
  announcedAt: `${tomorrow}T13:00:00.000Z`,
  note: "Financial Results",
};

const apollo: EarningsEvent = {
  exchange: "NSE",
  tradingSymbol: "APOLLO",
  company: "Apollo Micro Systems Limited",
  dateKey: forward,
  status: "scheduled",
  announcedAt: null,
  note: "",
};

function readyState(events: EarningsEvent[]): EarningsState {
  return {
    status: "ready",
    market: "NSE",
    events,
    fetchedAt: Date.now(),
    stale: false,
    loading: false,
    error: null,
  };
}

function fakePlatformSymbols() {
  return {
    resolve: vi.fn(async (symbol: PlatformSymbol) => ({
      ...symbol,
      hostSymbol: `HOST:${symbol.tradingSymbol}`,
      name: symbol.tradingSymbol,
      description: symbol.tradingSymbol,
      logoUrls: [],
    })),
    toPlatform: vi.fn(async () => null),
  } as unknown as PlatformSymbolsApi;
}

function fakeQuotes() {
  return {
    subscribe: vi.fn((ticker: string, listener: (quote: unknown) => void) => {
      listener({ s: "ok", n: ticker, v: { chp: 1.23 } });
      return () => {};
    }),
  } as unknown as QuotesApi;
}

async function render(
  options: {
    state?: EarningsState;
    platform?: PlatformSymbolsApi;
    quotes?: QuotesApi;
    chart?: ReturnType<typeof fakeChart>;
  } = {},
): Promise<{ root: HTMLDivElement; refresh: ReturnType<typeof vi.fn> }> {
  const current = options.state ?? readyState([reliance, tcs, apollo]);
  const refresh = vi.fn(async () => current);
  const api = {
    subscribe: vi.fn((next: (state: EarningsState) => void) => {
      next(current);
      return () => {};
    }),
    refresh,
    getState: vi.fn(() => current),
  } as unknown as EarningsApi;

  const chart = options.chart ?? fakeChart();
  window.atlasEarnings = api;
  window.atlasPlatformSymbols = options.platform ?? fakePlatformSymbols();
  window.atlasQuotes = options.quotes ?? fakeQuotes();
  window.__atlas_tv = { activeChart: () => chart } as unknown as ChartWidget;

  target = document.createElement("div");
  document.body.append(target);
  component = mount(Earnings, { target });

  return { root: target, refresh };
}

function fakeChart() {
  return {
    symbol: vi.fn(() => null),
    setSymbol: vi.fn(async () => {}),
    onSymbolChanged: vi.fn(() => ({
      subscribe: vi.fn(),
      unsubscribe: vi.fn(),
    })),
  };
}

function row(root: HTMLElement, ticker: string): HTMLButtonElement | null {
  return root.querySelector<HTMLButtonElement>(
    `.atlas-earnings__row[data-trading-symbol="${ticker}"]`,
  );
}

function section(root: HTMLElement, text: string): HTMLButtonElement | null {
  return (
    [...root.querySelectorAll<HTMLButtonElement>(".atlas-earnings__section")].find((element) =>
      element.textContent.includes(text),
    ) ?? null
  );
}

afterEach(() => {
  if (component) unmount(component);
  target?.remove();
  component = undefined;
  target = undefined;
  delete window.atlasEarnings;
  delete window.atlasPlatformSymbols;
  delete window.atlasQuotes;
  delete window.__atlas_tv;
  vi.restoreAllMocks();
});

describe("Earnings page", () => {
  it("renders relative sections and only expands recent days by default", async () => {
    const { root } = await render();

    await vi.waitFor(() => {
      expect(section(root, "Today")).not.toBeNull();
      expect(section(root, "Tomorrow")).not.toBeNull();
      expect(row(root, "RELIANCE")).not.toBeNull();
      expect(row(root, "TCS")).not.toBeNull();
    });

    expect(row(root, "APOLLO")).toBeNull();
    expect(section(root, "Today")?.getAttribute("aria-expanded")).toBe("true");
    expect(section(root, "Tomorrow")?.getAttribute("aria-expanded")).toBe("true");
  });

  it("filters by company and expands matching forward sections", async () => {
    const { root } = await render();
    const input = root.querySelector<HTMLInputElement>('input[aria-label="Filter earnings"]');
    expect(input).not.toBeNull();

    input!.value = "Apollo";
    input!.dispatchEvent(new Event("input", { bubbles: true }));

    await vi.waitFor(() => {
      expect(row(root, "APOLLO")).not.toBeNull();
      expect(row(root, "RELIANCE")).toBeNull();
      expect(section(root, "Today")).toBeNull();
    });

    expect(section(root, "Tomorrow")).toBeNull();
    expect(
      [...root.querySelectorAll(".atlas-earnings__section")].some((element) =>
        element.textContent.includes("Apollo"),
      ),
    ).toBe(false);
    expect(
      [...root.querySelectorAll(".atlas-earnings__section")].some(
        (element) => element.getAttribute("aria-expanded") === "true",
      ),
    ).toBe(true);
  });

  it("opens the resolved host symbol on the chart", async () => {
    const chart = fakeChart();
    const platform = fakePlatformSymbols();
    const { root } = await render({ chart, platform });

    await vi.waitFor(() => expect(row(root, "RELIANCE")).not.toBeNull());
    row(root, "RELIANCE")!.click();

    await vi.waitFor(() => {
      expect(platform.resolve).toHaveBeenCalledWith({
        exchange: "NSE",
        tradingSymbol: "RELIANCE",
      });
      expect(chart.setSymbol).toHaveBeenCalledWith("HOST:RELIANCE");
    });
  });

  it("moves through rows with arrow keys and follows the chart", async () => {
    const chart = fakeChart();
    const { root } = await render({ chart });

    await vi.waitFor(() => expect(row(root, "RELIANCE")).not.toBeNull());
    const first = row(root, "RELIANCE")!;
    first.focus();
    first.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));

    await vi.waitFor(() => {
      expect(chart.setSymbol).toHaveBeenCalledWith("HOST:TCS");
    });
  });

  it("shows the filing time for announced results", async () => {
    const { root } = await render();

    await vi.waitFor(() => expect(row(root, "TCS")).not.toBeNull());
    expect(row(root, "TCS")?.textContent).toContain("18:30");
    await vi.waitFor(() => {
      expect(row(root, "TCS")?.textContent).toContain("+1.23%");
    });
  });

  it("collapses and expands a section", async () => {
    const { root } = await render();
    await vi.waitFor(() => expect(row(root, "RELIANCE")).not.toBeNull());

    section(root, "Today")!.click();
    await vi.waitFor(() => {
      expect(row(root, "RELIANCE")).toBeNull();
      expect(section(root, "Today")?.getAttribute("aria-expanded")).toBe("false");
    });

    section(root, "Today")!.click();
    await vi.waitFor(() => expect(row(root, "RELIANCE")).not.toBeNull());
  });

  it("expands all sections from the header menu", async () => {
    const { root } = await render();
    root
      .querySelector<HTMLButtonElement>(".atlas-watchlist__overflow-button")
      ?.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0 }));

    await vi.waitFor(() => {
      expect(root.querySelector('[data-slot="menu-content"]')).not.toBeNull();
    });

    const expand = [...root.querySelectorAll<HTMLButtonElement>('[data-slot="menu-item"]')].find(
      (button) => button.textContent.includes("Expand all"),
    );
    expand?.click();

    await vi.waitFor(() => expect(row(root, "APOLLO")).not.toBeNull());
  });

  it("shows an empty state when nothing is scheduled", async () => {
    const { root } = await render({ state: readyState([]) });

    await vi.waitFor(() => {
      expect(root.textContent).toContain("No earnings scheduled.");
    });
  });

  it("keeps the table in an error state and retries", async () => {
    const state: EarningsState = {
      status: "unavailable",
      market: "NSE",
      events: [],
      fetchedAt: null,
      stale: false,
      loading: false,
      error: "NSE unavailable",
    };
    const { root, refresh } = await render({ state });

    await vi.waitFor(() => {
      expect(root.textContent).toContain("NSE unavailable");
    });

    const retry = [
      ...root.querySelectorAll<HTMLButtonElement>(".atlas-watchlist__empty-action"),
    ].find((button) => button.textContent.includes("Try again"));
    retry?.click();

    await vi.waitFor(() => expect(refresh).toHaveBeenCalledWith({ force: true }));
  });
});
