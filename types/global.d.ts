import type { QuotesApi } from "@atlas/core/lib/quotes/quotes";
import type { StorageApi } from "@atlas/core/lib/storage/storage";
import type { SymbolsApi } from "@atlas/core/lib/symbols/symbols";
import type { WatchList } from "@atlas/core/lib/watchlist/watchlist";
import type { WidgetBar } from "@atlas/core/components/widget-bar/widgetbar";
import type { ChartWidget, TradingViewNamespace } from "./chart";

declare global {
  interface Window {
    __atlas_tv?: ChartWidget;
    TradingView?: TradingViewNamespace;
    atlasWidgetBar?: WidgetBar;
    atlasWatchlist?: WatchList;
    atlasSymbols?: SymbolsApi;
    atlasQuotes?: QuotesApi;
    atlasStorage?: StorageApi;
    findWidgetBar?: () => WidgetBar | null;
  }
}
