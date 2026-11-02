import type { Symbols } from "../src/core/lib/symbols/symbols";
import type { Watchlist } from "../src/core/lib/watchlist/watchlist";
import type { WidgetBarApi } from "./widgetbar";

declare global {
  interface Window {
    __atlas_tv?: any;
    TradingView?: any;
    atlasWidgetBar?: WidgetBarApi;
    atlasWatchlist?: Watchlist;
    atlasSymbols?: Symbols;
    findWidgetBar?: () => WidgetBarApi | null;
    findWatchlist?: () => Watchlist | null;
    findSymbols?: () => Symbols | null;
  }
}
