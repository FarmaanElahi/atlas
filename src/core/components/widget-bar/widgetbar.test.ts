import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MountContext, WidgetBarApi, WidgetDefinition } from "../../../../types/widgetbar";
import { installFindWidgetBarDiscovery } from "./find-widget-bar";

const chartHook = vi.hoisted(() => ({
  current: null as ((widget: any) => void) | null,
}));

vi.mock("../../patch/tradingview", () => ({
  onChartWidget: (hook: (widget: any) => void) => {
    chartHook.current = hook;
    return () => {};
  },
}));

vi.mock("../../pages", () => ({ pages: [] }));

import { WidgetBar } from "./widgetbar";

type LayoutPage = {
  name: string;
  title: string;
  icon: string;
  element: () => HTMLElement;
  tab?: { onActiveStateChange?: (active: boolean) => void };
};

type Host = {
  frame: HTMLIFrameElement;
  document: Document;
  layout: {
    pages: LayoutPage[];
    createPage: () => LayoutPage;
    switchPage: (index: number) => void;
    setMinimizedState: (minimized: boolean) => void;
    requestOptimalWidth: () => void;
  };
  widget: any;
};

function required<T extends Element>(element: T | null): T {
  if (!element) throw new Error("Missing test element");
  return element;
}

function frameWindow(frame: HTMLIFrameElement) {
  const window = frame.contentWindow;
  if (!window) throw new Error("Missing frame window");
  return window;
}

function createHost(): Host {
  const frame = document.createElement("iframe");
  document.body.append(frame);

  const frameDocument = frame.contentDocument;
  if (!frameDocument) throw new Error("Missing iframe document");

  frameDocument.body.innerHTML = `
    <div class="widgetbar-wrap">
      <div class="widgetbar-tabs">
        <div data-name="right-toolbar">
          <button class="isActive-host" aria-pressed="true" data-name="base">
            <span role="img"><svg width="44" height="44"></svg></span>
          </button>
          <div class="filler-test"></div>
        </div>
      </div>
      <div class="widgetbar-pages">
        <div class="widgetbar-page host-page"></div>
      </div>
    </div>
  `;

  const pagesContainer = required(frameDocument.querySelector<HTMLElement>(".widgetbar-pages"));
  const hostElement = required(frameDocument.querySelector<HTMLElement>(".host-page"));
  const pages: LayoutPage[] = [
    { name: "base", title: "Base", icon: "", element: () => hostElement },
  ];

  const layout = {
    pages,
    createPage() {
      const element = frameDocument.createElement("div");
      element.className = "widgetbar-page";
      pagesContainer.append(element);

      const page: LayoutPage = { name: "", title: "", icon: "", element: () => element };
      pages.push(page);
      return page;
    },
    switchPage(index: number) {
      pages.forEach((page, pageIndex) => page.tab?.onActiveStateChange?.(pageIndex === index));
    },
    setMinimizedState(minimized: boolean) {
      if (minimized) pages.forEach((page) => page.tab?.onActiveStateChange?.(false));
    },
    requestOptimalWidth() {},
  };

  const widget = {
    onChartReady(callback: () => void) {
      callback();
    },
    widgetbar() {
      return {
        _widgetbar: { layout },
        changeWidgetBarVisibility() {},
      };
    },
  };

  return { frame, document: frameDocument, layout, widget };
}

async function attach(bar: WidgetBar, widget: any) {
  chartHook.current?.(widget);
  await Promise.resolve();
  await Promise.resolve();
}

function makeDefinition(id: string) {
  const mount = vi.fn((context: MountContext) => {
    context.parent.textContent = id;
  });
  const definition: WidgetDefinition = {
    id,
    name: id,
    icon: '<svg width="44" height="44"></svg>',
    mount,
  };

  return { definition, mount };
}

beforeEach(() => {
  document.body.innerHTML = "";
  document.documentElement.className = "theme-dark";
  chartHook.current = null;
  delete window.atlasWidgetBar;
  delete window.findWidgetBar;
});

afterEach(() => {
  document.body.innerHTML = "";
  delete window.atlasWidgetBar;
  delete window.findWidgetBar;
});

describe("WidgetBar", () => {
  it("creates tabs and pages for registrations made before attachment", async () => {
    const bar = new WidgetBar();
    bar.registerWidget(makeDefinition("watchlist").definition);

    const host = createHost();
    await attach(bar, host.widget);

    expect(host.document.querySelector('[data-name="atlas-watchlist"]')).not.toBeNull();
    expect(host.document.querySelector('[data-atlas-widget="watchlist"]')).not.toBeNull();
    expect(host.layout.pages).toHaveLength(2);
  });

  it("creates late registrations and mounts them on first open", async () => {
    const host = createHost();
    const bar = new WidgetBar();
    await attach(bar, host.widget);

    const { definition, mount } = makeDefinition("scanner");
    bar.registerWidget(definition);

    expect(host.document.querySelector('[data-name="atlas-scanner"]')).not.toBeNull();
    expect(mount).not.toHaveBeenCalled();

    bar.openWidget("scanner");

    expect(bar.getActiveWidget()).toBe("scanner");
    expect(mount).toHaveBeenCalledTimes(1);
    expect(host.document.querySelector('[data-atlas-widget="scanner"]')?.textContent).toBe(
      "scanner",
    );
  });

  it("closes and reopens without remounting the page", async () => {
    const host = createHost();
    const bar = new WidgetBar();
    const { definition, mount } = makeDefinition("watchlist");
    bar.registerWidget(definition);
    await attach(bar, host.widget);

    bar.openWidget("watchlist");
    const tab = required(
      host.document.querySelector<HTMLButtonElement>('[data-name="atlas-watchlist"]'),
    );
    expect(tab.getAttribute("aria-pressed")).toBe("true");

    bar.toggleWidget("watchlist");
    expect(bar.getActiveWidget()).toBeNull();
    expect(tab.getAttribute("aria-pressed")).toBe("false");

    bar.toggleWidget("watchlist");
    expect(bar.getActiveWidget()).toBe("watchlist");
    expect(tab.getAttribute("aria-pressed")).toBe("true");
    expect(mount).toHaveBeenCalledTimes(1);
  });

  it("clears the active Atlas widget when a host tab is selected", async () => {
    const host = createHost();
    const bar = new WidgetBar();
    const { definition } = makeDefinition("watchlist");
    bar.registerWidget(definition);
    await attach(bar, host.widget);

    bar.openWidget("watchlist");
    expect(bar.getActiveWidget()).toBe("watchlist");

    host.layout.switchPage(0);

    expect(bar.getActiveWidget()).toBeNull();
    const tab = required(
      host.document.querySelector<HTMLButtonElement>('[data-name="atlas-watchlist"]'),
    );
    expect(tab.getAttribute("aria-pressed")).toBe("false");
  });

  it("rejects duplicate widget ids", () => {
    const bar = new WidgetBar();
    const { definition } = makeDefinition("watchlist");
    bar.registerWidget(definition);

    expect(() => bar.registerWidget(definition)).toThrow("Duplicate widget id: watchlist");
  });

  it("exposes the parent API inside the chart iframe", async () => {
    const host = createHost();
    const bar = new WidgetBar();
    bar.registerWidget(makeDefinition("watchlist").definition);
    await attach(bar, host.widget);

    frameWindow(host.frame).parent.atlasWidgetBar = bar;

    expect(frameWindow(host.frame).findWidgetBar?.()).toBe(bar);
  });
});

describe("findWidgetBar discovery", () => {
  it("injects into existing and later same-origin frames", async () => {
    const api: WidgetBarApi = {
      registerWidget() {},
      openWidget() {},
      toggleWidget() {},
      closeWidget() {},
      getActiveWidget() {
        return null;
      },
    };
    const existing = document.createElement("iframe");
    document.body.append(existing);

    frameWindow(existing).parent.atlasWidgetBar = api;

    installFindWidgetBarDiscovery(window);
    expect(frameWindow(existing).findWidgetBar?.()).toBe(api);

    const late = document.createElement("iframe");
    document.body.append(late);

    await vi.waitFor(() => {
      expect(frameWindow(late).findWidgetBar?.()).toBe(api);
    });
  });
});
