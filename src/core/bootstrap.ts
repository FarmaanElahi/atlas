import { installFindWidgetBarDiscovery } from "./components/widget-bar/find-widget-bar";
import { WidgetBar } from "./components/widget-bar/widgetbar";
import { onChartWidget, installTradingViewCapture } from "./patch/tradingview";
import { SymbolsApi } from "./lib/symbols/symbols";
import { WatchList } from "./lib/watchlist/watchlist";

installTradingViewCapture();

onChartWidget((widget) => {
  window.atlasWatchlist = new WatchList(widget);
  window.atlasSymbols = new SymbolsApi(widget);

  const widgetBar = new WidgetBar();
  window.atlasWidgetBar = widgetBar;
  void widgetBar.attach(widget);
});

installFindWidgetBarDiscovery();
