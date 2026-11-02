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
