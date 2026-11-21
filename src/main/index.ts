import { installFindWidgetBarDiscovery } from "@atlas/core/components/widget-bar/find-widget-bar";
import { WidgetBar } from "@atlas/core/components/widget-bar/widgetbar";
import { BackupApi } from "@atlas/core/lib/backup/backup";
import { ChartInkApi } from "@atlas/core/lib/chartink/chartink";
import { EarningsApi } from "@atlas/core/lib/earnings/earnings";
import { HalalStockApi } from "@atlas/core/lib/halal/halal";
import { IpoApi } from "@atlas/core/lib/ipo/ipo";
import { JournalApi } from "@atlas/core/lib/journal/journal";
import { installIndicatorInjection } from "@atlas/core/lib/indicator/inject";
import { installIndicatorLabels } from "@atlas/core/lib/indicator/label-source";
import { PlatformSymbolsApi } from "@atlas/core/lib/platform-symbols/platform-symbols";
import { QuotesApi } from "@atlas/core/lib/quotes/quotes";
import { StorageApi } from "@atlas/core/lib/storage/storage";
import { SymbolsApi } from "@atlas/core/lib/symbols/symbols";
import { WatchList } from "@atlas/core/lib/watchlist/watchlist";
import { installTradingViewCapture, onChartWidget } from "@atlas/core/patch/tradingview";

const storageApi = new StorageApi();
window.atlasStorage = storageApi;

installIndicatorInjection();
installIndicatorLabels();
installTradingViewCapture();

window.atlasChartInk = new ChartInkApi(storageApi);
window.atlasEarnings = new EarningsApi();
window.atlasHalalStocks = new HalalStockApi();
window.atlasIpo = new IpoApi(storageApi);
window.atlasJournal = new JournalApi(storageApi);
window.atlasBackup = new BackupApi();

onChartWidget((widget) => {
  window.atlasWatchlist = new WatchList(widget, storageApi);

  const symbols = new SymbolsApi(widget);
  window.atlasSymbols = symbols;
  window.atlasPlatformSymbols = new PlatformSymbolsApi(symbols);
  window.atlasQuotes = new QuotesApi(widget);

  const widgetBar = new WidgetBar();
  window.atlasWidgetBar = widgetBar;
  void widgetBar.attach(widget);
});

installFindWidgetBarDiscovery();
