import type { ChartWidget, TradingViewNamespace, WidgetConstructor } from "../../../types/chart";

const wrapped = new WeakSet<object>();
const beforeConstruct = new Set<(options: unknown) => void>();
const afterConstruct = new Set<(widget: ChartWidget) => void>();
let installed = false;
let readyWidget: Promise<ChartWidget> | null = null;

// Hooks run before construction, so they can change the widget options.
export function onBeforeWidgetConstruct(hook: (options: unknown) => void) {
  beforeConstruct.add(hook);

  return () => {
    beforeConstruct.delete(hook);
  };
}

// Listeners receive the first chart widget once the chart reports ready.
export function onChartWidget(hook: (widget: ChartWidget) => void) {
  afterConstruct.add(hook);
  if (window.__atlas_tv) notify(window.__atlas_tv, hook);

  return () => {
    afterConstruct.delete(hook);
  };
}

function notify(widget: ChartWidget, hook: (widget: ChartWidget) => void): void {
  void whenReady(widget).then((ready) => {
    try {
      hook(ready);
    } catch (error) {
      console.warn("[atlas] chart widget hook failed", error);
    }
  });
}

// The host contract is event-driven: chartReady resolves, or onChartReady calls
// back. This promise is created once and shared by every consumer.
function whenReady(widget: ChartWidget): Promise<ChartWidget> {
  if (!readyWidget) {
    readyWidget = new Promise((resolve) => {
      const done = () => resolve(widget);

      const fallback = () => {
        if (typeof widget.onChartReady !== "function") {
          done();
          return;
        }

        try {
          widget.onChartReady(done);
        } catch (error) {
          console.warn("[atlas] onChartReady failed", error);
          done();
        }
      };

      if (typeof widget.chartReady === "function") {
        try {
          void widget.chartReady().then(done, fallback);
          return;
        } catch (error) {
          console.warn("[atlas] chartReady failed; falling back to onChartReady", error);
        }
      }

      fallback();
    });
  }

  return readyWidget;
}

function isChartWidget(value: unknown): value is ChartWidget {
  return (
    !!value &&
    typeof value === "object" &&
    "widgetbar" in value &&
    typeof value.widgetbar === "function"
  );
}

function capture(instance: unknown) {
  // Only the chart widget exposes widgetbar(). The first one wins.
  if (!isChartWidget(instance)) return;
  if (window.__atlas_tv) return;

  window.__atlas_tv = instance;
  for (const hook of afterConstruct) notify(instance, hook);
}

function wrapConstructor(original: WidgetConstructor) {
  // Wrap each constructor once so every new widget instance is recorded.
  if (wrapped.has(original)) return original;

  const proxy = new Proxy(original, {
    construct(target, args, newTarget) {
      for (const hook of beforeConstruct) hook(args[0]);

      const instance = Reflect.construct(target, args, newTarget);
      capture(instance);
      return instance;
    },
  });

  wrapped.add(original);
  wrapped.add(proxy);
  return proxy;
}

function wrapNamespace(value: TradingViewNamespace): TradingViewNamespace {
  // Replace the widget constructor on the TradingView namespace.
  if (!value.widget) return value;
  value.widget = wrapConstructor(value.widget);
  return value;
}

export function installTradingViewCapture() {
  if (installed) return;
  installed = true;

  let current = window.TradingView ? wrapNamespace(window.TradingView) : undefined;

  // Trap the global so a late-defined TradingView is wrapped too.
  Object.defineProperty(window, "TradingView", {
    configurable: true,
    enumerable: true,
    get: () => current,
    set: (value: unknown) => {
      current = value && typeof value === "object" ? wrapNamespace(value) : undefined;
    },
  });
}
