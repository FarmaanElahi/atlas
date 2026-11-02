import type { HostWatchlist } from "./watchlist";

export interface Datafeed {
  resolveSymbol(symbol: string, onResolve: (info: any) => void, onError: () => void): void;
}

/** The chart widget captured from `TradingView.widget`. */
export interface ChartWidget {
  _options?: { datafeed?: Datafeed };
  options?: { datafeed?: Datafeed };
  datafeed?: Datafeed;
  chartReady?: () => Promise<unknown>;
  onChartReady?: (callback: () => void) => void;
  watchList?: () => HostWatchlist | Promise<HostWatchlist>;
  widgetbar: () => any;
}
