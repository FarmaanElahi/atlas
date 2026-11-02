import { bootstrapTradingView } from "../core/bootstrap";
import { WidgetBar } from "../core/components/widget-bar/widgetbar";
import { installFinderDiscovery } from "../core/lib/find-api";
import { Symbols } from "../core/lib/symbols/symbols";
import { Watchlist } from "../core/lib/watchlist/watchlist";

window.atlasSymbols = new Symbols();
window.atlasWatchlist = new Watchlist();
window.atlasWidgetBar = new WidgetBar();

installFinderDiscovery();
bootstrapTradingView();
