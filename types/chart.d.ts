/** The standard fields returned by the host datafeed's resolveSymbol. */
export interface SymbolInfo {
  name: string;
  ticker?: string;
  description?: string;
  logo_urls?: string[];
  [key: string]: unknown;
}

export interface QuoteValues {
  ch?: number;
  chp?: number;
  short_name?: string;
  exchange?: string;
  description?: string;
  lp?: number;
  ask?: number;
  bid?: number;
  open_price?: number;
  high_price?: number;
  low_price?: number;
  prev_close_price?: number;
  volume?: number;
  [key: string]: unknown;
}

export interface QuoteData {
  s: "ok" | "error";
  n: string;
  v?: QuoteValues;
  errmsg?: string;
}

export interface Datafeed {
  resolveSymbol(
    symbol: string,
    onResolve: (info: SymbolInfo) => void,
    onError: (reason?: string) => void,
  ): void;
  subscribeQuotes(
    symbols: string[],
    fastSymbols: string[],
    listener: (quotes: QuoteData[]) => void,
    listenerGUID: string,
  ): void;
  unsubscribeQuotes(listenerGUID: string): void;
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

export interface ChartSubscription {
  subscribe?: (context: unknown, callback: () => void) => void;
  unsubscribe?: (context: unknown, callback: () => void) => void;
}

export interface ChartApi {
  symbol?: () => string | null;
  setSymbol?: (symbol: string) => Promise<void>;
  onSymbolChanged?: () => ChartSubscription;
}

export interface HostWidgetBarTab {
  name: string;
  title: string;
  onActiveStateChange?: (active: boolean) => void;
}

export interface HostWidgetBarPage {
  name: string;
  title: string;
  icon: string;
  tab?: HostWidgetBarTab;
  element: () => HTMLElement;
}

export interface HostWidgetBarLayout {
  pages: HostWidgetBarPage[];
  createPage(): HostWidgetBarPage;
  switchPage(index: number): void;
  setMinimizedState(minimized: boolean): void;
  requestOptimalWidth(): void;
}

export interface HostWidgetBar {
  _widgetbar?: { layout?: HostWidgetBarLayout };
  changeWidgetBarVisibility(visible: boolean): void;
}

export type WidgetConstructor = new (...args: unknown[]) => unknown;

export interface TradingViewNamespace {
  widget?: WidgetConstructor;
}

/** The chart widget captured from `TradingView.widget`. */
export interface ChartWidget {
  _options: ChartOptions;
  activeChart?: () => ChartApi | null;
  chartReady?: () => Promise<unknown>;
  onChartReady?: (callback: () => void) => void;
  watchList?: () => Promise<HostWatchlist>;
  widgetbar: () => Promise<HostWidgetBar>;
}
