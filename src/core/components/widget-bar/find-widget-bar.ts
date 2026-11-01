const observedDocuments = new WeakMap<Document, MutationObserver>();
const observedFrames = new WeakSet<HTMLIFrameElement>();

// Lets code in the chart iframe find the parent Atlas API without knowing the frame layout.
export function installFindWidgetBar(target: Window = window) {
  Object.defineProperty(target, "findWidgetBar", {
    configurable: true,
    value: () => {
      let current: Window = target;

      for (;;) {
        try {
          if (current.atlasWidgetBar) return current.atlasWidgetBar;
        } catch {
          return null;
        }

        if (current.parent === current) return null;
        current = current.parent;
      }
    },
  });
}

function injectFrame(frame: HTMLIFrameElement) {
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

  installFindWidgetBar(frameWindow);
  observeDocument(frameDocument);
}

function scanAddedNodes(mutations: MutationRecord[]) {
  for (const mutation of mutations) {
    for (const node of mutation.addedNodes) {
      if (node.nodeType !== Node.ELEMENT_NODE) continue;

      const element = node as Element;
      if (element.tagName === "IFRAME") injectFrame(element as HTMLIFrameElement);
      for (const frame of element.querySelectorAll("iframe")) injectFrame(frame);
    }
  }
}

function observeDocument(document: Document) {
  if (observedDocuments.has(document)) return;

  const view = document.defaultView;
  if (!view) return;

  const observer = new view.MutationObserver((mutations) => scanAddedNodes(mutations));
  observer.observe(document, { childList: true, subtree: true });
  observedDocuments.set(document, observer);

  for (const frame of document.querySelectorAll("iframe")) injectFrame(frame);
}

// Installs findWidgetBar on the target and every same-origin frame below it.
export function installFindWidgetBarDiscovery(target: Window = window) {
  installFindWidgetBar(target);
  observeDocument(target.document);
}
