import type { SymbolsApi } from "./symbols";
import type { WatchlistApi } from "./watchlist-api";
import type { WidgetBarApi } from "./widgetbar";

declare global {
  interface Window {
    __atlas_tv?: any;
    TradingView?: any;
    atlasWidgetBar?: WidgetBarApi;
    atlasWatchlist?: WatchlistApi;
    atlasSymbols?: SymbolsApi;
    findWidgetBar?: () => WidgetBarApi | null;
  }
}
