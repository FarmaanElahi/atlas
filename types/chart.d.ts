export interface Datafeed {
  resolveSymbol(symbol: string, onResolve: (info: any) => void, onError: () => void): void;
}

/** The host's native watchlist manager, returned by `widget.watchList()`. */
export interface HostWatchlist {
  getAllLists(): Record<string, { title?: string; symbols?: string[] }> | null;
  getList(id: string): string[] | null;
  getActiveListId(): string | null;
  setActiveList(id: string): void;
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
