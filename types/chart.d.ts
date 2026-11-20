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

export interface SearchSymbolResultItem {
  symbol: string;
  full_name: string;
  description?: string;
  exchange?: string;
  ticker?: string;
  type?: string;
  inst?: string;
  name?: string;
  logo_urls?: string[];
  Ticker_t?: string;
  Sym_t?: string;
  [key: string]: unknown;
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
  searchSymbols(
    userInput: string,
    exchange: string,
    symbolType: string,
    onResult: (symbols: SearchSymbolResultItem[]) => void,
    onError?: (reason?: string) => void,
  ): void;
}

export interface HostWatchlistEntry {
  id: string;
  title?: string;
  symbols?: string[];
}

export interface HostSubscription<TArgs extends unknown[] = unknown[]> {
  subscribe(object: unknown, member: (...args: TArgs) => void): void;
  unsubscribe(object: unknown, member: (...args: TArgs) => void): void;
}

/** The host's native watchlist manager, returned by `widget.watchList()`. */
export interface HostWatchlist {
  getAllLists(): Record<string, HostWatchlistEntry> | null;
  getList(id: string): string[] | null;
  getActiveListId(): string | null;
  setActiveList(id: string): void;
  createList(title?: string, symbols?: string[], listId?: string): HostWatchlistEntry | null;
  updateList(id: string, symbols: string[]): void;
  renameList(id: string, title: string): void;
  deleteList(id: string): void;
  saveList(list: { id: string; title: string; symbols: string[] }): boolean;
  onListChanged(): HostSubscription<[id: string]>;
  onActiveListChanged(): HostSubscription<[]>;
  onListAdded(): HostSubscription<[id: string, symbols: string[]]>;
  onListRemoved(): HostSubscription<[id: string]>;
  onListRenamed(): HostSubscription<[id: string, oldTitle: string, newTitle: string]>;
}

export interface ChartOptions {
  datafeed: Datafeed;
}

export interface ChartSubscription {
  subscribe?: (context: unknown, callback: () => void) => void;
  unsubscribe?: (context: unknown, callback: () => void) => void;
}

/** A host execution shape: an arrow with a text label and tooltip. */
export interface ExecutionShapeApi {
  setText(text: string): void;
  setTooltip(tooltip: string): void;
  setTextColor(color: string): void;
  setArrowColor(color: string): void;
  setDirection(direction: "buy" | "sell"): void;
  setTime(time: number): void;
  setPrice(price: number): void;
  setArrowHeight(height: number): void;
  setArrowSpacing(spacing: number): void;
  remove(): void;
}

export interface ChartApi {
  symbol?: () => string | null;
  setSymbol?: (symbol: string) => Promise<void>;
  onSymbolChanged?: () => ChartSubscription;
  onDataLoaded?: () => ChartSubscription;
  onVisibleRangeChanged?: () => ChartSubscription;
  createExecutionShape?: () => Promise<ExecutionShapeApi>;
  removeEntity?: (entityId: string) => void;
  getVisibleRange?: () => { from: number; to: number };
  setVisibleRange?: (
    range: { from: number; to: number },
    options?: { percentRightMargin?: number },
  ) => void;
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
