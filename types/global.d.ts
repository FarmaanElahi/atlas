import type { WidgetBarApi } from "./widgetbar";

declare global {
  interface Window {
    __atlas_tv?: any;
    TradingView?: any;
    atlasWidgetBar?: WidgetBarApi;
    findWidgetBar?: () => WidgetBarApi | null;
  }
}
