import { bootstrapTradingView } from "../core/bootstrap";
import { installFindWidgetBarDiscovery } from "../core/components/widget-bar/find-widget-bar";
import { WidgetBar } from "../core/components/widget-bar/widgetbar";
import { onChartWidget } from "../core/patch/tradingview";
import { Symbols } from "../core/lib/symbols/symbols";
import { WatchList } from "../core/lib/watchlist/watchlist";

bootstrapTradingView();

onChartWidget((widget) => {
  window.atlasWatchlist = new WatchList(widget);
  window.atlasSymbols = new Symbols(widget);
});

window.atlasWidgetBar = new WidgetBar();
installFindWidgetBarDiscovery();
