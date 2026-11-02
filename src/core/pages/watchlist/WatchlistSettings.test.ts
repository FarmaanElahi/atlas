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
          columns: { last: true, change: true, changePercent: true, turnover: true },
          columnWidths: {
            symbol: 95,
            last: 54,
            change: 44,
            changePercent: 44,
            turnover: 49,
          },
        },
        onChange,
        onClose: vi.fn(),
      },
    });

    const checkbox = target.querySelector<HTMLInputElement>('input[type="checkbox"]');
    checkbox?.click();

    expect(onChange).toHaveBeenCalledWith({ showLogos: false });
  });
});
