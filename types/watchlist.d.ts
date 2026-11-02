export interface ListSummary {
  id: string;
  title: string;
}

export interface ListSnapshot extends ListSummary {
  symbols: string[];
}

export interface WatchlistPageData {
  lists: Record<string, ListSummary>;
  activeId: string | null;
  snapshot: ListSnapshot | null;
}

/** The host's native watchlist manager, returned by `widget.watchList()`. */
export interface HostWatchlist {
  getAllLists(): Record<string, { title?: string } | null> | null;
  getList(id: string): string[] | null;
  getActiveListId(): string | number | null;
  setActiveList(id: string): void;
}

/** The public API exposed at `window.atlasWatchlist`. */
export interface WatchlistApi {
  getAllLists(): Promise<Record<string, ListSummary>>;
  getActiveListId(): Promise<string | null>;
  getList(id?: string): Promise<ListSnapshot | null>;
  getPageData(): Promise<WatchlistPageData>;
  setActiveList(id: string): Promise<void>;
}
