import { installFindWidgetBarDiscovery } from "./components/widget-bar/find-widget-bar";
import { WidgetBar } from "./components/widget-bar/widgetbar";
import { onChartWidget, installTradingViewCapture } from "./patch/tradingview";
import { Symbols } from "./lib/symbols/symbols";
import { WatchList } from "./lib/watchlist/watchlist";

export function bootstrapTradingView() {
  installTradingViewCapture();

  onChartWidget((widget) => {
    window.atlasWatchlist = new WatchList(widget);
    window.atlasSymbols = new Symbols(widget);
  });

  window.atlasWidgetBar = new WidgetBar();
  installFindWidgetBarDiscovery();
}
