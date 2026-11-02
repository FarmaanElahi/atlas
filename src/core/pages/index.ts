import { mount } from "svelte";
import type { WidgetDefinition } from "../../../types/widgetbar";
import { applyTheme, ensureStyles } from "../components/ui/styles";
import Earnings from "./earnings/Earnings.svelte";
import { EARNINGS_ICON, PINE_JS_ICON, SCANNER_ICON, WATCHLIST_ICON } from "./icons";
import Indicators from "./indicators/Indicators.svelte";
import Scanner from "./scanner/Scanner.svelte";
import Watchlist from "./watchlist/Watchlist.svelte";

function page(
  id: string,
  name: string,
  icon: string,
  component: Parameters<typeof mount>[0],
): WidgetDefinition {
  return {
    id,
    name,
    icon,
    mount(context) {
      ensureStyles(context.document);
      applyTheme(context.parent);
      mount(component, { target: context.parent });
    },
  };
}

export const pages: WidgetDefinition[] = [
  page("watchlist", "Watchlist", WATCHLIST_ICON, Watchlist),
  page("earnings", "Earnings", EARNINGS_ICON, Earnings),
  page("scanner", "Scanner", SCANNER_ICON, Scanner),
  page("indicators", "Indicators", PINE_JS_ICON, Indicators),
];
