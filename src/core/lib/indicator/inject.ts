import { onBeforeWidgetConstruct } from "../../patch/tradingview";
import { buildStudies, type Study } from "./compile";
import { indicatorStore } from "./store";

type HostGetter = (PineJS: any) => unknown;

const hookedOptions = new WeakSet<object>();
let installed = false;

/**
 * Chain the chart's own indicator getter. The host getter runs first so broker
 * indicators are never replaced; Atlas studies are appended after it.
 */
export function chainIndicatorGetter(original: HostGetter | undefined): HostGetter {
  return async function (this: unknown, PineJS: any): Promise<Study[]> {
    let hostStudies: unknown[] = [];

    if (original) {
      try {
        const result = await original.call(this, PineJS);
        if (Array.isArray(result)) hostStudies = result;
      } catch (error) {
        console.warn("[atlas:indicators] Broker indicators failed:", error);
      }
    }

    try {
      const scripts = await indicatorStore.getAll();
      return [...hostStudies, ...buildStudies(scripts, PineJS)];
    } catch (error) {
      console.warn("[atlas:indicators] Could not load Atlas indicators:", error);
      return hostStudies;
    }
  };
}

export function installIndicatorInjection(): void {
  if (installed) return;
  installed = true;

  onBeforeWidgetConstruct((options: any) => {
    if (!options || hookedOptions.has(options)) return;
    hookedOptions.add(options);

    const original = options.custom_indicators_getter ?? options.getCustomIndicators;
    const chained = chainIndicatorGetter(original);

    options.custom_indicators_getter = chained;
    options.getCustomIndicators = chained;
  });
}
