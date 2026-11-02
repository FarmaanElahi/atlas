import { bootstrapTradingView } from "../core/bootstrap";
import { installFindWidgetBarDiscovery } from "../core/components/widget-bar/find-widget-bar";
import { WidgetBar } from "../core/components/widget-bar/widgetbar";
import { installIndicatorInjection } from "../core/lib/indicator/inject";

window.atlasWidgetBar = new WidgetBar();
installFindWidgetBarDiscovery();
installIndicatorInjection();
bootstrapTradingView();
