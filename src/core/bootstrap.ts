import { installFindWidgetBarDiscovery } from "@atlas/core/components/widget-bar/find-widget-bar";
import { WidgetBar } from "@atlas/core/components/widget-bar/widgetbar";
import { onChartWidget, installTradingViewCapture } from "@atlas/core/patch/tradingview";
import { SymbolsApi } from "@atlas/core/lib/symbols/symbols";
import { WatchList } from "@atlas/core/lib/watchlist/watchlist";

installTradingViewCapture();

onChartWidget((widget) => {
  window.atlasWatchlist = new WatchList(widget);
  window.atlasSymbols = new SymbolsApi(widget);

  const widgetBar = new WidgetBar();
  window.atlasWidgetBar = widgetBar;
  void widgetBar.attach(widget);
});

installFindWidgetBarDiscovery();
