import { installFindWidgetBarDiscovery } from "@atlas/core/components/widget-bar/find-widget-bar";
import { WidgetBar } from "@atlas/core/components/widget-bar/widgetbar";
import { installIndicatorInjection } from "@atlas/core/lib/indicator/inject";
import { installIndicatorLabels } from "@atlas/core/lib/indicator/label-source";
import { QuotesApi } from "@atlas/core/lib/quotes/quotes";
import { StorageApi } from "@atlas/core/lib/storage/storage";
import { SymbolsApi } from "@atlas/core/lib/symbols/symbols";
import { WatchList } from "@atlas/core/lib/watchlist/watchlist";
import { installTradingViewCapture, onChartWidget } from "@atlas/core/patch/tradingview";

installIndicatorInjection();
installIndicatorLabels();
installTradingViewCapture();

const storageApi = new StorageApi();
window.atlasStorage = storageApi;

onChartWidget((widget) => {
  window.atlasWatchlist = new WatchList(widget, storageApi);
  window.atlasSymbols = new SymbolsApi(widget);
  window.atlasQuotes = new QuotesApi(widget);

  const widgetBar = new WidgetBar();
  window.atlasWidgetBar = widgetBar;
  void widgetBar.attach(widget);
});

installFindWidgetBarDiscovery();
