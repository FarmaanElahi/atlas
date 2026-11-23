import { mount, tick, unmount } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import CommandPalette from "./CommandPalette.svelte";

let component: ReturnType<typeof mount> | undefined;
let target: HTMLDivElement | undefined;

function render(openWidget = vi.fn()): HTMLDivElement {
  target = document.createElement("div");
  document.body.append(target);
  component = mount(CommandPalette, {
    target,
    props: {
      widgets: [
        { id: "watchlist", name: "Watchlist" },
        { id: "journal", name: "Journal" },
      ],
      openWidget,
      closeWidget: vi.fn(),
    },
  });
  return target;
}

afterEach(() => {
  if (component) unmount(component);
  target?.remove();
  component = undefined;
  target = undefined;
});

describe("CommandPalette", () => {
  it("opens on Cmd+K and switches pages", async () => {
    const openWidget = vi.fn();
    render(openWidget);
    await tick();

    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "k", metaKey: true, bubbles: true }),
    );
    await tick();
    await tick();

    const dialog = document.querySelector(
      '[data-slot="dialog-content"][aria-label="Command palette"]',
    );
    expect(dialog).not.toBeNull();
    expect(dialog?.textContent).toContain("Go to Watchlist");
    expect(dialog?.textContent).toContain("Go to Journal");

    const items = [...document.querySelectorAll<HTMLElement>('[data-slot="command-item"]')];
    items.find((item) => item.textContent.includes("Journal"))?.click();
    await tick();

    expect(openWidget).toHaveBeenCalledWith("journal");
  });
});
