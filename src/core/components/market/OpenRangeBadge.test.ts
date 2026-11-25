import { mount, unmount } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import OpenRangeBadge from "./OpenRangeBadge.svelte";

type Component = ReturnType<typeof mount>;

let component: Component | undefined;
let target: HTMLDivElement | undefined;

function render(open: number, high: number, low: number): HTMLElement {
  target = document.createElement("div");
  document.body.append(target);
  component = mount(OpenRangeBadge, { target, props: { open, high, low } });
  return target;
}

afterEach(() => {
  if (component) unmount(component);
  target?.remove();
  component = undefined;
  target = undefined;
});

describe("OpenRangeBadge", () => {
  it("renders O=H", () => {
    const badge = render(100, 100, 99).querySelector(".atlas-open-range");
    expect(badge?.textContent).toBe("O=H");
    expect(badge?.getAttribute("title")).toBe("Open equals high");
  });

  it("renders O=L", () => {
    const badge = render(100, 101, 100).querySelector(".atlas-open-range");
    expect(badge?.textContent).toBe("O=L");
    expect(badge?.getAttribute("title")).toBe("Open equals low");
  });

  it("renders O=H=L when the day is flat", () => {
    const badge = render(100, 100, 100).querySelector(".atlas-open-range");
    expect(badge?.textContent).toBe("O=H=L");
  });

  it("renders nothing when open is inside the range", () => {
    expect(render(100, 101, 99).querySelector(".atlas-open-range")).toBeNull();
  });
});
