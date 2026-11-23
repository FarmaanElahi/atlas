import uiCss from "./ui.css?inline";
import { installDialogFocusTrap } from "./dialog-focus";

const observers = new WeakMap<HTMLElement, MutationObserver>();
const applied = new WeakMap<HTMLElement, Record<string, string>>();

// Svelte component styles would target the top document, not the chart iframe.
export function ensureStyles(document: Document) {
  installDialogFocusTrap(document);
  if (document.querySelector("style[data-atlas-ui]")) return;

  const style = document.createElement("style");
  style.dataset.atlasUi = "";
  style.textContent = uiCss;
  document.head.append(style);
}

function visibleColor(value: string) {
  return value === "transparent" || value === "rgba(0, 0, 0, 0)" ? "" : value;
}

function firstComputed(
  document: Document,
  selectors: string[],
  read: (style: CSSStyleDeclaration) => string,
) {
  for (const selector of selectors) {
    const element = document.querySelector(selector);
    if (!element) continue;

    const value = read(document.defaultView!.getComputedStyle(element));
    if (value) return value;
  }

  return "";
}

// The host exposes one --tv-* variable, so sample its rendered surfaces instead.
export function applyTheme(root: HTMLElement) {
  const document = root.ownerDocument;
  const previous = applied.get(root) ?? {};

  const sync = () => {
    const tokens = {
      "--atlas-bg": firstComputed(
        document,
        [".widgetbar-pages", ".widgetbar-tabs", ".widgetbar-wrap"],
        (style) => visibleColor(style.backgroundColor),
      ),
      "--atlas-fg": firstComputed(document, [".widgetbar-pages", ".widgetbar-tabs"], (style) =>
        visibleColor(style.color),
      ),
      "--atlas-border": firstComputed(document, [".widgetbar-pages"], (style) => {
        const hasBorder =
          style.borderTopWidth !== "0px" ||
          style.borderRightWidth !== "0px" ||
          style.borderBottomWidth !== "0px" ||
          style.borderLeftWidth !== "0px";
        return hasBorder ? visibleColor(style.borderColor) : "";
      }),
      "--atlas-font": firstComputed(
        document,
        [".widgetbar-pages", ".widgetbar-tabs"],
        (style) => style.fontFamily,
      ),
    };

    for (const [name, value] of Object.entries(tokens)) {
      // A transient empty sample during a host animation must not clear a
      // good token; keep the last valid value instead.
      if (!value || previous[name] === value) continue;
      root.style.setProperty(name, value);
      previous[name] = value;
    }
  };

  applied.set(root, previous);
  sync();
  if (observers.has(root)) return;

  const observer = new MutationObserver(() => sync());
  // Theme changes arrive as a class on the host shell. Watching inline style
  // here resynced on every pixel of a widget-bar drag, which repainted the
  // whole page and flashed the UI.
  const options: MutationObserverInit = {
    attributes: true,
    attributeFilter: ["class", "data-theme"],
  };

  const targets = [
    document.documentElement,
    document.body,
    document.querySelector(".widgetbar-wrap"),
    document.querySelector(".widgetbar-pages"),
    document.querySelector(".widgetbar-tabs"),
  ];

  for (const target of targets) {
    if (target) observer.observe(target, options);
  }

  observers.set(root, observer);
}
