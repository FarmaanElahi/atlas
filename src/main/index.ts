import { installFindWidgetBarDiscovery } from "@atlas/core/components/widget-bar/find-widget-bar";
import { WidgetBar } from "@atlas/core/components/widget-bar/widgetbar";
import { SymbolsApi } from "@atlas/core/lib/symbols/symbols";
import { WatchList } from "@atlas/core/lib/watchlist/watchlist";
import { installTradingViewCapture, onChartWidget } from "@atlas/core/patch/tradingview";

installTradingViewCapture();

onChartWidget((widget) => {
  window.atlasWatchlist = new WatchList(widget);
  window.atlasSymbols = new SymbolsApi(widget);

  const widgetBar = new WidgetBar();
  window.atlasWidgetBar = widgetBar;
  void widgetBar.attach(widget);
});

installFindWidgetBarDiscovery();
