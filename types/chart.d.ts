/** The standard fields returned by the host datafeed's resolveSymbol. */
export interface SymbolInfo {
  name: string;
  ticker?: string;
  description?: string;
  logo_urls?: string | string[];
  [key: string]: unknown;
}

export interface Datafeed {
  resolveSymbol(
    symbol: string,
    onResolve: (info: SymbolInfo | null) => void,
    onError: () => void,
  ): void;
}

/** The host's native watchlist manager, returned by `widget.watchList()`. */
export interface HostWatchlist {
  getAllLists(): Record<string, { title?: string; symbols?: string[] }> | null;
  getList(id: string): string[] | null;
  getActiveListId(): string | null;
  setActiveList(id: string): void;
}

export interface ChartOptions {
  datafeed: Datafeed;
}

/** The chart widget captured from `TradingView.widget`. */
export interface ChartWidget {
  _options: ChartOptions;
  chartReady?: () => Promise<unknown>;
  onChartReady?: (callback: () => void) => void;
  watchList?: () => Promise<HostWatchlist>;
  widgetbar: () => Promise<any>;
}
