import type { ListSnapshot, ListSummary, WatchlistPageData } from "./watchlist";

/** The public API exposed at `window.atlasWatchlist`. */
export interface WatchlistApi {
  getAllLists(): Promise<Record<string, ListSummary>>;
  getActiveListId(): Promise<string | null>;
  getList(id?: string): Promise<ListSnapshot | null>;
  getPageData(): Promise<WatchlistPageData>;
  setActiveList(id: string): Promise<void>;
}
