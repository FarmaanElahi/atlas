import { mount, unmount } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ScanRow } from "@atlas/core/lib/chartink/types";
import ChartInkRow from "./ChartInkRow.svelte";

type Component = ReturnType<typeof mount>;

let component: Component | undefined;
let target: HTMLDivElement | undefined;

afterEach(() => {
  if (component) unmount(component);
  target?.remove();
  component = undefined;
  target = undefined;
  delete window.atlasPlatformSymbols;
  delete window.atlasQuotes;
});

describe("ChartInkRow", () => {
  it("shows the open-range badge from the scan values", () => {
    const row: ScanRow = {
      key: "nse:TEST",
      platform: null,
      tradingSymbol: "TEST",
      company: "Test Ltd",
      values: { open: 100, high: 100, low: 99 },
    };

    target = document.createElement("div");
    document.body.append(target);
    component = mount(ChartInkRow, {
      target,
      props: {
        row,
        columns: [],
        selected: false,
        halalStatus: null,
        earningsDate: null,
        onSelect: vi.fn(),
        onNavigate: vi.fn(),
      },
    });

    expect(target.querySelector(".atlas-open-range")?.textContent).toBe("O=H");
  });

  it("uses live quote OHLC when the scan has no open-range values", async () => {
    window.atlasPlatformSymbols = {
      resolve: vi.fn(async () => ({
        exchange: "NSE",
        tradingSymbol: "JLHL",
        hostSymbol: "NSE:JLHL",
        name: "Jupiter Life Line Hospitals",
        description: "",
        logoUrls: [],
      })),
    } as unknown as typeof window.atlasPlatformSymbols;
    window.atlasQuotes = {
      subscribe: vi.fn((ticker: string, listener: (quote: unknown) => void) => {
        listener({
          s: "ok",
          n: ticker,
          v: { lp: 345.75, open_price: 298, high_price: 300, low_price: 298, ltt: 1 },
        });
        return () => {};
      }),
    } as unknown as typeof window.atlasQuotes;

    const row: ScanRow = {
      key: "nse:JLHL",
      platform: { exchange: "NSE", tradingSymbol: "JLHL" },
      tradingSymbol: "JLHL",
      company: "Jupiter Life Line Hospitals",
      values: {},
    };

    target = document.createElement("div");
    document.body.append(target);
    component = mount(ChartInkRow, {
      target,
      props: {
        row,
        columns: [],
        selected: false,
        halalStatus: null,
        earningsDate: null,
        onSelect: vi.fn(),
        onNavigate: vi.fn(),
      },
    });

    await vi.waitFor(() => {
      expect(target?.querySelector(".atlas-open-range")?.textContent).toBe("O=L");
    });
  });
});
