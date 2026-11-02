import { mount, unmount } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import WatchlistSettings from "./WatchlistSettings.svelte";

type Component = ReturnType<typeof mount>;

let component: Component | undefined;
let target: HTMLDivElement | undefined;

afterEach(() => {
  if (component) unmount(component);
  target?.remove();
  component = undefined;
  target = undefined;
});

describe("WatchlistSettings", () => {
  it("reports display setting changes", () => {
    const onChange = vi.fn();
    target = document.createElement("div");
    document.body.append(target);
    component = mount(WatchlistSettings, {
      target,
      props: {
        settings: {
          showLogos: true,
          showQuotes: true,
          columnWidths: { symbol: 160, last: 58, change: 52, changePercent: 50 },
        },
        onChange,
        onClose: vi.fn(),
      },
    });

    const checkboxes = [...target.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
    checkboxes[1]?.click();

    expect(onChange).toHaveBeenCalledWith({ showQuotes: false });
  });
});
