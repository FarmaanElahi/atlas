import type { WidgetBarApi } from "../../../../types/widgetbar";
import { installFinder, installFinderDiscovery } from "../../lib/find-api";

export function installFindWidgetBar(target: Window = window): void {
  installFinder<WidgetBarApi>(target, "findWidgetBar", "atlasWidgetBar");
}

// Kept for the widget-bar tests and callers; it installs every Atlas finder.
export function installFindWidgetBarDiscovery(target: Window = window): void {
  installFinderDiscovery(target);
}
