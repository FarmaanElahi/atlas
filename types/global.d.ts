import type { SymbolsApi } from "../src/core/lib/symbols/symbols";
import type { WatchList } from "../src/core/lib/watchlist/watchlist";
import type { WidgetBar } from "../src/core/components/widget-bar/widgetbar";

declare global {
  interface Window {
    __atlas_tv?: any;
    TradingView?: any;
    atlasWidgetBar?: WidgetBar;
    atlasWatchlist?: WatchList;
    atlasSymbols?: SymbolsApi;
    findWidgetBar?: () => WidgetBar | null;
  }
}
