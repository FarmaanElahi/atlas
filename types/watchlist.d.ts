export type ColorName = "Red" | "Blue" | "Green" | "Yellow" | "Purple" | "Cyan" | "Pink";

export type ListKind = "host" | "combo";

export interface ListSummary {
  id: string;
  title: string;
  kind: ListKind;
  color?: ColorName;
  memberListIds?: string[];
}

export interface ListSnapshot extends ListSummary {
  symbols: string[];
}

export interface ComboDefinition {
  id: string;
  title: string;
  memberListIds: string[];
}

export interface WatchlistPageData {
  lists: Record<string, ListSummary>;
  activeId: string | null;
  snapshot: ListSnapshot | null;
}
