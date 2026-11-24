import { mount, tick, unmount } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ColorName, WatchList } from "@atlas/core/lib/watchlist/watchlist";
import SymbolColorRibbon from "./SymbolColorRibbon.svelte";

type Component = ReturnType<typeof mount>;

let component: Component | undefined;
let target: HTMLDivElement | undefined;

function createApi(color: string | null = null, lastColor: string | null = "Red") {
  const listeners = new Set<() => void>();
  const api = {
    color,
    lastColor,
    getSymbolColor: vi.fn(async () => api.color),
    setSymbolColor: vi.fn(async (_symbol: string, next: string | null) => {
      api.color = next;
    }),
    getLastColor: vi.fn(async () => api.lastColor),
    setLastColor: vi.fn(async (next: string) => {
      api.lastColor = next;
    }),
    onListChanged: vi.fn((listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }),
    onListAdded: vi.fn(() => () => {}),
    onListRemoved: vi.fn(() => () => {}),
    onListRenamed: vi.fn(() => () => {}),
    emitListChanged: () => {
      for (const listener of listeners) listener();
    },
  };

  return api;
}

function render(api: ReturnType<typeof createApi>, color?: ColorName | null): HTMLButtonElement {
  window.atlasWatchlist = api as unknown as WatchList;
  target = document.createElement("div");
  document.body.append(target);
  component = mount(SymbolColorRibbon, {
    target,
    props: { symbol: "NSE:TCS", ...(color === undefined ? {} : { color }) },
  });

  return target.querySelector<HTMLButtonElement>(".atlas-symbol-color-ribbon__button")!;
}

async function openPalette(button: HTMLButtonElement): Promise<void> {
  button.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0 }));
  await tick();
  await vi.waitFor(() => {
    expect(target?.querySelector('[data-slot="menu-content"]')).not.toBeNull();
  });
}

afterEach(() => {
  if (component) unmount(component);
  target?.remove();
  component = undefined;
  target = undefined;
  delete window.atlasWatchlist;
});

describe("SymbolColorRibbon", () => {
  it("opens the palette and applies a color", async () => {
    const api = createApi();
    const button = render(api);

    await vi.waitFor(() => {
      expect(api.getSymbolColor).toHaveBeenCalledWith("NSE:TCS");
    });

    await openPalette(button);
    expect(target?.querySelectorAll('[data-slot="menu-radio-item"]')).toHaveLength(7);

    const green = [
      ...(target?.querySelectorAll<HTMLButtonElement>('[data-slot="menu-radio-item"]') ?? []),
    ].find((item) => item.textContent.includes("Green"));
    green?.click();

    await vi.waitFor(() => {
      expect(api.setSymbolColor).toHaveBeenCalledWith("NSE:TCS", "Green");
      expect(api.setLastColor).toHaveBeenCalledWith("Green");
    });
  });

  it("clears the color from the menu", async () => {
    const api = createApi("Red");
    const button = render(api);

    await vi.waitFor(() => {
      expect(button.title).toBe("Flag: Red");
    });

    await openPalette(button);
    [...(target?.querySelectorAll<HTMLButtonElement>('[data-slot="menu-item"]') ?? [])]
      .find((item) => item.textContent.includes("Clear flag"))
      ?.click();

    await vi.waitFor(() => {
      expect(api.setSymbolColor).toHaveBeenCalledWith("NSE:TCS", null);
    });
  });

  it("marks an uncolored ribbon as empty for hover-only styling", () => {
    const button = render(createApi(null), null);
    expect(button.hasAttribute("data-empty")).toBe(true);
  });

  it("keeps a colored ribbon visible", () => {
    const button = render(createApi("Red"), "Green");
    expect(button.hasAttribute("data-empty")).toBe(false);
  });

  it("uses a managed color without subscribing to host list events", async () => {
    const api = createApi("Red");
    const button = render(api, "Green");

    await vi.waitFor(() => {
      expect(button.title).toBe("Flag: Green");
    });
    expect(api.getSymbolColor).not.toHaveBeenCalled();
    expect(api.onListChanged).not.toHaveBeenCalled();
  });

  it("refreshes when a list change makes the symbol colored", async () => {
    const api = createApi(null);
    const button = render(api);

    await vi.waitFor(() => {
      expect(api.onListChanged).toHaveBeenCalled();
    });

    api.color = "Green";
    api.emitListChanged();

    await vi.waitFor(() => {
      expect(button.title).toBe("Flag: Green");
    });
  });
});
