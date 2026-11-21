import type { ChartInkApi } from "@atlas/core/lib/chartink/chartink";
import type { EarningsApi } from "@atlas/core/lib/earnings/earnings";
import type { HalalStockApi } from "@atlas/core/lib/halal/halal";
import type { IpoApi } from "@atlas/core/lib/ipo/ipo";
import type { BackupApi } from "@atlas/core/lib/backup/backup";
import type { JournalApi } from "@atlas/core/lib/journal/journal";
import type { PlatformSymbolsApi } from "@atlas/core/lib/platform-symbols/platform-symbols";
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
    atlasChartInk?: ChartInkApi;
    atlasEarnings?: EarningsApi;
    atlasHalalStocks?: HalalStockApi;
    atlasIpo?: IpoApi;
    atlasJournal?: JournalApi;
    atlasBackup?: BackupApi;
    atlasSymbols?: SymbolsApi;
    atlasPlatformSymbols?: PlatformSymbolsApi;
    atlasQuotes?: QuotesApi;
    atlasStorage?: StorageApi;
    findWidgetBar?: () => WidgetBar | null;
  }
}
