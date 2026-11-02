import type { SymbolsApi } from "../src/core/lib/symbols/symbols";
import type { WatchList } from "../src/core/lib/watchlist/watchlist";
import type { WidgetBar } from "../src/core/components/widget-bar/widgetbar";
import type { ChartWidget, TradingViewNamespace } from "./chart";

declare global {
  interface Window {
    __atlas_tv?: ChartWidget;
    TradingView?: TradingViewNamespace;
    atlasWidgetBar?: WidgetBar;
    atlasWatchlist?: WatchList;
    atlasSymbols?: SymbolsApi;
    findWidgetBar?: () => WidgetBar | null;
  }
}
