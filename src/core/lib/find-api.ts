import type { WidgetBarApi } from "../../../types/widgetbar";
import type { Symbols } from "./symbols/symbols";
import type { Watchlist } from "./watchlist/watchlist";

type FinderName = "findWidgetBar" | "findWatchlist" | "findSymbols";
type GlobalName = "atlasWidgetBar" | "atlasWatchlist" | "atlasSymbols";
type AtlasApi = WidgetBarApi | Watchlist | Symbols;

const observedDocuments = new WeakMap<Document, MutationObserver>();
const observedFrames = new WeakSet<HTMLIFrameElement>();

export function installFinder<T>(target: Window, finder: FinderName, globalName: GlobalName): void {
  Object.defineProperty(target, finder, {
    configurable: true,
    value: (): T | null => {
      let current: Window = target;

      for (;;) {
        try {
          const api = (current as any)[globalName] as AtlasApi | undefined;
          if (api) return api as T;
        } catch {
          return null;
        }

        if (current.parent === current) return null;
        current = current.parent;
      }
    },
  });
}

export function installFindApis(target: Window = window): void {
  installFinder<WidgetBarApi>(target, "findWidgetBar", "atlasWidgetBar");
  installFinder<Watchlist>(target, "findWatchlist", "atlasWatchlist");
  installFinder<Symbols>(target, "findSymbols", "atlasSymbols");
}

function injectFrame(frame: HTMLIFrameElement): void {
  if (!observedFrames.has(frame)) {
    observedFrames.add(frame);
    frame.addEventListener("load", () => injectFrame(frame));
  }

  let frameDocument: Document | null;
  try {
    frameDocument = frame.contentDocument;
  } catch {
    // Cross-origin frame; no bridge in v1.
    return;
  }

  if (!frameDocument) return;
  const frameWindow = frameDocument.defaultView;
  if (!frameWindow) return;

  installFindApis(frameWindow);
  observeDocument(frameDocument);
}

function scanAddedNodes(mutations: MutationRecord[]): void {
  for (const mutation of mutations) {
    for (const node of mutation.addedNodes) {
      if (node.nodeType !== Node.ELEMENT_NODE) continue;

      const element = node as Element;
      if (element.tagName === "IFRAME") injectFrame(element as HTMLIFrameElement);
      for (const frame of element.querySelectorAll("iframe")) injectFrame(frame);
    }
  }
}

function observeDocument(document: Document): void {
  if (observedDocuments.has(document)) return;

  const view = document.defaultView;
  if (!view) return;

  const observer = new view.MutationObserver((mutations) => scanAddedNodes(mutations));
  observer.observe(document, { childList: true, subtree: true });
  observedDocuments.set(document, observer);

  for (const frame of document.querySelectorAll("iframe")) injectFrame(frame);
}

// Installs every Atlas finder on the target and every same-origin frame below it.
export function installFinderDiscovery(target: Window = window): void {
  installFindApis(target);
  observeDocument(target.document);
}
