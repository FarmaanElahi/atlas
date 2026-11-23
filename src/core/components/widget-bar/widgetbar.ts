import { mountCommandPalette } from "@atlas/core/components/command-palette/mount";
import { pages } from "@atlas/core/pages";
import { installFindWidgetBar } from "./find-widget-bar";
import type {
  ChartWidget,
  HostWidgetBar,
  HostWidgetBarLayout,
  HostWidgetBarPage,
} from "@atlas/types/chart";

export type AtlasTheme = "light" | "dark";

export interface MountContext {
  parent: HTMLElement;
  document: Document;
  window: Window;
  getTheme: () => AtlasTheme;
}

export interface WidgetDefinition {
  id: string;
  name: string;
  icon: string;
  mount: (context: MountContext) => void;
}

export class WidgetBar {
  private readonly widgets = new Map<string, WidgetDefinition>();
  private readonly pages = new Map<
    string,
    { page: HostWidgetBarPage; button: HTMLButtonElement; root: HTMLDivElement; mounted: boolean }
  >();
  private widgetbar: HostWidgetBar | null = null;
  private layout: HostWidgetBarLayout | null = null;
  private activeId: string | null = null;
  private activeClass?: string;

  constructor() {
    for (const page of pages) this.registerWidget(page);
  }

  registerWidget(definition: WidgetDefinition) {
    if (this.widgets.has(definition.id)) {
      throw new Error(`Duplicate widget id: ${definition.id}`);
    }

    this.widgets.set(definition.id, definition);
    if (this.layout) this.createPage(definition);
  }

  openWidget(id: string) {
    const definition = this.widgets.get(id);
    const entry = this.pages.get(id);
    if (!definition || !entry || !this.layout || !this.widgetbar) return;

    const index = this.layout.pages.indexOf(entry.page);
    if (index === -1) return;

    this.activeClass = this.activeTabClass() ?? this.activeClass;

    // Private host layout calls: switch page, expand the bar, resize it.
    this.layout.switchPage(index);
    this.layout.setMinimizedState(false);
    this.widgetbar.changeWidgetBarVisibility(true);
    this.layout.requestOptimalWidth();
    this.activeId = id;

    this.mountPage(definition, entry);
  }

  toggleWidget(id: string) {
    if (this.activeId === id) this.closeWidget();
    else this.openWidget(id);
  }

  closeWidget() {
    if (!this.activeId || !this.layout) return;

    this.layout.setMinimizedState(true);
    this.layout.requestOptimalWidth();
    this.activeId = null;
  }

  getActiveWidget() {
    return this.activeId;
  }

  async attach(widget: ChartWidget) {
    if (this.layout) return;

    // The widgetbar API is private; the capture layer delivers a ready widget.
    const widgetbar = await widget.widgetbar();

    const layout = widgetbar._widgetbar?.layout;
    if (!layout) return;
    // The bar lives in the chart iframe. Re-query it; do not store the frame.
    const frameDocument = this.chartDocument();
    if (!frameDocument) return;

    installFindWidgetBar(frameDocument.defaultView!);

    this.widgetbar = widgetbar;
    this.layout = layout;
    this.activeClass = this.activeTabClass();

    for (const definition of this.widgets.values()) this.createPage(definition);

    const theme = this.themeOf(frameDocument);
    mountCommandPalette(frameDocument, {
      theme,
      widgets: [...this.widgets.values()].map((definition) => ({
        id: definition.id,
        name: definition.name,
      })),
      openWidget: (id) => this.openWidget(id),
      closeWidget: () => this.closeWidget(),
    });
  }

  private createPage(definition: WidgetDefinition) {
    if (!this.layout || this.pages.has(definition.id)) return;

    const frameDocument = this.chartDocument();
    if (!frameDocument) return;

    const page = this.layout.createPage();
    page.name = `atlas-${definition.id}`;
    page.title = definition.name;
    page.icon = definition.icon;

    const button = this.createTab(frameDocument, definition);
    page.tab = {
      name: page.name,
      title: definition.name,
      onActiveStateChange: (active: boolean) => {
        button.setAttribute("aria-pressed", String(active));
        button.classList.toggle("atlas-active", active);
        if (this.activeClass) button.classList.toggle(this.activeClass, active);

        if (active) this.activeId = definition.id;
        else if (this.activeId === definition.id) this.activeId = null;
      },
    };

    const root = frameDocument.createElement("div");
    root.className = "atlas-widget-root";
    root.dataset.atlasWidget = definition.id;
    root.style.height = "100%";
    page.element().append(root);

    this.pages.set(definition.id, { page, button, root, mounted: false });
  }

  private createTab(frameDocument: Document, definition: WidgetDefinition) {
    const toolbar = frameDocument.querySelector<HTMLElement>(
      '.widgetbar-tabs [data-name="right-toolbar"]',
    );
    if (!toolbar) throw new Error("Widget bar toolbar not found");

    const template = toolbar.querySelector<HTMLButtonElement>("button");
    if (!template) throw new Error("Widget bar tab template not found");

    const button = template.cloneNode(true) as HTMLButtonElement;
    button.removeAttribute("id");
    button.dataset.name = `atlas-${definition.id}`;
    button.setAttribute("aria-label", definition.name);
    button.setAttribute("data-tooltip", definition.name);
    button.setAttribute("aria-pressed", "false");
    button.setAttribute("tabindex", "0");

    for (const cls of [...button.classList]) {
      if (cls.startsWith("isActive-")) button.classList.remove(cls);
    }

    const icon = button.querySelector('[role="img"]');
    if (icon) {
      icon.innerHTML = definition.icon;

      // The host icon slot does not size a bare SVG; copy the template's size.
      const svg = icon.querySelector("svg");
      const templateSvg = template.querySelector('[role="img"] svg');
      if (svg) {
        svg.setAttribute("width", templateSvg?.getAttribute("width") ?? "44");
        svg.setAttribute("height", templateSvg?.getAttribute("height") ?? "44");
      }
    } else {
      button.innerHTML = definition.icon;
    }

    const filler = toolbar.querySelector('[class^="filler-"]');
    toolbar.insertBefore(button, filler);

    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.toggleWidget(definition.id);
    });

    return button;
  }

  // Mount once, lazily, after the page is visible; keep it alive on collapse.
  private mountPage(
    definition: WidgetDefinition,
    entry: { root: HTMLDivElement; mounted: boolean },
  ) {
    entry.root.dataset.atlasTheme = this.themeOf(entry.root.ownerDocument);

    if (entry.mounted) return;
    entry.mounted = true;

    definition.mount({
      parent: entry.root,
      document: entry.root.ownerDocument,
      window: entry.root.ownerDocument.defaultView!,
      getTheme: () => this.themeOf(entry.root.ownerDocument),
    });
  }

  private themeOf(document: Document) {
    const root = document.documentElement;
    if (root.classList.contains("theme-dark")) return "dark";
    if (root.classList.contains("theme-light")) return "light";

    const scheme = document.defaultView?.getComputedStyle(root).colorScheme ?? "";
    return scheme.includes("dark") ? "dark" : "light";
  }

  private activeTabClass() {
    const frameDocument = this.chartDocument();
    if (!frameDocument) return undefined;

    const activeButton = frameDocument.querySelector<HTMLButtonElement>(
      '.widgetbar-tabs button[aria-pressed="true"]',
    );
    if (activeButton) {
      const active = [...activeButton.classList].find((name) => name.startsWith("isActive-"));
      if (active) return active;
    }

    // The active class is generated and may not exist on any button yet.
    // Find it in the host stylesheets, next to the tab's own classes.
    const template = frameDocument.querySelector<HTMLButtonElement>(
      '.widgetbar-tabs [data-name="right-toolbar"] button',
    );
    const templateClasses = template ? [...template.classList] : [];
    const candidates: { className: string; selector: string }[] = [];

    const walk = (rules: CSSRuleList) => {
      for (const rule of rules) {
        const selector = "selectorText" in rule ? String(rule.selectorText) : "";
        for (const match of selector.matchAll(/\.(isActive-[\w-]+)/g)) {
          const className = match[1];
          if (className) candidates.push({ className, selector });
        }
        if ("cssRules" in rule) walk(rule.cssRules as CSSRuleList);
      }
    };

    for (const sheet of frameDocument.styleSheets) {
      try {
        walk(sheet.cssRules);
      } catch {
        // Cross-origin stylesheet; skip it.
      }
    }

    return candidates.find(({ selector }) =>
      templateClasses.some((className) => selector.includes(`.${className}`)),
    )?.className;
  }

  // Find the chart iframe by its widget bar, without keeping a reference to it.
  private chartDocument() {
    for (const frame of document.querySelectorAll("iframe")) {
      const frameDocument = frame.contentDocument;
      if (frameDocument?.querySelector(".widgetbar-wrap")) return frameDocument;
    }

    return null;
  }
}
