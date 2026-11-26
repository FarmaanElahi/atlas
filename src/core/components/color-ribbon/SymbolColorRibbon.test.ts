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

function choices(): HTMLButtonElement[] {
  return [
    ...(target?.querySelectorAll<HTMLButtonElement>(".atlas-symbol-color-ribbon__choice") ?? []),
  ];
}

afterEach(() => {
  if (component) unmount(component);
  target?.remove();
  component = undefined;
  target = undefined;
  delete window.atlasWatchlist;
});

describe("SymbolColorRibbon", () => {
  it("applies the last-used color when clicking an uncolored ribbon", async () => {
    const api = createApi();
    const button = render(api);

    await vi.waitFor(() => {
      expect(api.getSymbolColor).toHaveBeenCalledWith("NSE:TCS");
    });
    button.click();

    await vi.waitFor(() => {
      expect(api.setSymbolColor).toHaveBeenCalledWith("NSE:TCS", "Red");
      expect(api.setLastColor).toHaveBeenCalledWith("Red");
    });
    expect(button.hasAttribute("data-empty")).toBe(false);
  });

  it("opens a horizontal palette with no clear button on right click", async () => {
    const api = createApi(null, null);
    const button = render(api);
    await tick();

    button.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
    await tick();

    expect(target?.querySelector(".atlas-symbol-color-ribbon__header")?.textContent).toBe(
      "Flag/Unflag TCS",
    );
    expect(choices()).toHaveLength(7);
    expect(target?.querySelector(".atlas-symbol-color-ribbon__palette")).not.toBeNull();
    expect(target?.textContent).not.toContain("Clear");
    expect(target?.querySelector(".atlas-symbol-color-ribbon")?.classList.contains("is-open")).toBe(
      true,
    );
  });

  it("shows only the color row from an uncolored left click", async () => {
    const api = createApi(null, null);
    const button = render(api);

    button.click();

    await vi.waitFor(() => {
      expect(choices()).toHaveLength(7);
    });
    expect(target?.querySelector(".atlas-symbol-color-ribbon__header")).toBeNull();
  });

  it("toggles a color off when its swatch is clicked again", async () => {
    const api = createApi(null, null);
    const button = render(api);

    button.click();
    await vi.waitFor(() => {
      expect(choices()).toHaveLength(7);
    });

    const red = choices().find((choice) => choice.getAttribute("aria-label") === "Red color");
    red?.click();
    await vi.waitFor(() => {
      expect(
        target
          ?.querySelector(".atlas-symbol-color-ribbon__choice.is-selected")
          ?.getAttribute("aria-label"),
      ).toBe("Red color");
    });
    const selected = target?.querySelector<HTMLButtonElement>(
      ".atlas-symbol-color-ribbon__choice.is-selected",
    );
    selected?.click();
    await vi.waitFor(() => {
      expect(api.setSymbolColor).toHaveBeenLastCalledWith("NSE:TCS", null);
    });
    await tick();
    expect(target?.querySelector(".atlas-symbol-color-ribbon__choice.is-selected")).toBeNull();
  });

  it("uses a managed color without subscribing to host list events", async () => {
    const api = createApi("Red");
    const button = render(api, "Green");

    await vi.waitFor(() => {
      expect(button.title).toBe("Remove Green color");
    });
    expect(button.hasAttribute("data-empty")).toBe(false);
    expect(api.getSymbolColor).not.toHaveBeenCalled();
    expect(api.onListChanged).not.toHaveBeenCalled();
  });

  it("removes a color when clicking a colored ribbon", async () => {
    const api = createApi("Red");
    const button = render(api);

    await vi.waitFor(() => {
      expect(button.title).toBe("Remove Red color");
    });
    button.click();

    await vi.waitFor(() => {
      expect(api.setSymbolColor).toHaveBeenCalledWith("NSE:TCS", null);
    });
  });

  it("marks an uncolored ribbon as empty for hover-only styling", () => {
    const button = render(createApi(null), null);
    expect(button.hasAttribute("data-empty")).toBe(true);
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
      expect(button.title).toBe("Remove Green color");
    });
  });
});
