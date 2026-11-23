/*
 * jsdom 30 has no Popover API, no animation engine, and no matchMedia. ui-sdk
 * uses all three, so every overlay test would throw without a stand-in. These
 * shims track state only; jsdom does not paint, position, or apply the top
 * layer.
 *
 * lib.dom types declare these members as always present, so the probes read
 * them through an untyped record rather than fighting the compiler.
 */

type AnyRecord = Record<string, unknown>;

function shim(target: object, name: string, value: unknown): void {
  const record = target as AnyRecord;
  if (record[name] === undefined) record[name] = value;
}

shim(HTMLElement.prototype, "showPopover", function showPopover(this: HTMLElement): void {
  this.setAttribute("popover-open", "");
});

shim(HTMLElement.prototype, "hidePopover", function hidePopover(this: HTMLElement): void {
  this.removeAttribute("popover-open");
  this.dispatchEvent(new Event("toggle"));
});

shim(
  HTMLElement.prototype,
  "togglePopover",
  function togglePopover(this: HTMLElement, force?: boolean): void {
    const open = this.hasAttribute("popover-open");
    if (force === undefined ? !open : force) this.showPopover();
    else this.hidePopover();
  },
);

shim(Element.prototype, "scrollIntoView", function scrollIntoView(): void {});

// ui-sdk waits for exit animations by reading getAnimations(). An empty list
// means "no exit animation to wait for".
shim(Element.prototype, "getAnimations", function getAnimations(): Animation[] {
  return [];
});

shim(Element.prototype, "animate", function animate(): Animation {
  return {
    currentTime: 0,
    playState: "finished",
    finished: Promise.resolve(),
    cancel: () => {},
    finish: () => {},
    play: () => {},
    pause: () => {},
    reverse: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
  } as unknown as Animation;
});

// jsdom throws from contains() when the argument is not a Node. A real
// pointerup always has a target; one dispatched on window does not, and ui-sdk
// asks contains() about it. Match the DOM intent: not contained.
const nodeRecord = Node.prototype as unknown as AnyRecord;
const nativeContains = nodeRecord.contains as (this: Node, other: Node | null) => boolean;
nodeRecord.contains = function contains(this: Node, other: Node | null): boolean {
  if (!(other instanceof Node)) return false;
  return nativeContains.call(this, other);
};

shim(
  globalThis,
  "ResizeObserver",
  class ResizeObserver {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  },
);

shim(window, "matchMedia", (query: string) => ({
  matches: false,
  media: query,
  onchange: null,
  addEventListener: () => {},
  removeEventListener: () => {},
  addListener: () => {},
  removeListener: () => {},
  dispatchEvent: () => false,
}));
