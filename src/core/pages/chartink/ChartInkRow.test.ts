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
});
