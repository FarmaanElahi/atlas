const wrapped = new WeakSet<object>();
const beforeConstruct = new Set<(options: any) => void>();
const afterConstruct = new Set<(widget: any) => void>();
let installed = false;

// Hooks run before construction, so they can change the widget options.
export function onBeforeWidgetConstruct(hook: (options: any) => void) {
  beforeConstruct.add(hook);

  return () => {
    beforeConstruct.delete(hook);
  };
}

// Listeners receive the first chart widget once it exists.
export function onChartWidget(hook: (widget: any) => void) {
  afterConstruct.add(hook);
  if (window.__atlas_tv) hook(window.__atlas_tv);

  return () => {
    afterConstruct.delete(hook);
  };
}

function capture(instance: any) {
  // Only the chart widget exposes widgetbar(). The first one wins.
  if (!instance?.widgetbar) return;
  if (window.__atlas_tv) return;

  window.__atlas_tv = instance;
  for (const hook of afterConstruct) hook(instance);
}

function wrapConstructor(original: any) {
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

function wrapNamespace(value: any) {
  // Replace the widget constructor on the TradingView namespace.
  if (!value?.widget) return value;
  value.widget = wrapConstructor(value.widget);
  return value;
}

export function installTradingViewCapture() {
  if (installed) return;
  installed = true;

  let current = wrapNamespace(window.TradingView);

  // Trap the global so a late-defined TradingView is wrapped too.
  Object.defineProperty(window, "TradingView", {
    configurable: true,
    enumerable: true,
    get: () => current,
    set: (value: any) => {
      current = wrapNamespace(value);
    },
  });
}
