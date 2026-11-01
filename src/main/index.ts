import { bootstrapTradingView } from "../core/bootstrap";
import { installFindWidgetBarDiscovery } from "../core/components/widget-bar/find-widget-bar";
import { WidgetBar } from "../core/components/widget-bar/widgetbar";

window.atlasWidgetBar = new WidgetBar();
installFindWidgetBarDiscovery();
bootstrapTradingView();
