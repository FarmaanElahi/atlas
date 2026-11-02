import { bootstrapTradingView } from "../core/bootstrap";
import { installFindWidgetBarDiscovery } from "../core/components/widget-bar/find-widget-bar";
import { WidgetBar } from "../core/components/widget-bar/widgetbar";
import { Symbols } from "../core/lib/symbols/symbols";
import { Watchlist } from "../core/lib/watchlist/watchlist";

window.atlasSymbols = new Symbols();
window.atlasWatchlist = new Watchlist();
window.atlasWidgetBar = new WidgetBar();
installFindWidgetBarDiscovery();
bootstrapTradingView();
