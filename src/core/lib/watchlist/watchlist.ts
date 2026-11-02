import type { HostWatchlist } from "../../../../types/chart";
import { onChartWidget } from "../../patch/tradingview";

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

/** Host-read API exposed at `window.atlasWatchlist`. */
export class Watchlist {
  private readonly hostWatchlist: Promise<HostWatchlist | null>;

  constructor() {
    this.hostWatchlist = new Promise((resolve) => {
      onChartWidget(async (widget) => {
        try {
          if (typeof widget.watchList !== "function") {
            resolve(null);
            return;
          }

          resolve(await widget.watchList());
        } catch (error) {
          console.warn("[atlas:watchlist] Host watchlist is unavailable", error);
          resolve(null);
        }
      });
    });
  }

  async getAllLists(): Promise<Record<string, ListSummary>> {
    const host = await this.hostWatchlist;
    return this.hostLists(host);
  }

  async getActiveListId(): Promise<string | null> {
    const host = await this.hostWatchlist;
    return activeIdOf(host);
  }

  async getList(id?: string): Promise<ListSnapshot | null> {
    const host = await this.hostWatchlist;
    const listId = id ?? activeIdOf(host);
    if (!listId) return null;

    const lists = this.hostLists(host);
    return this.snapshotFor(listId, host, lists);
  }

  async getPageData(): Promise<WatchlistPageData> {
    const host = await this.hostWatchlist;
    const lists = this.hostLists(host);
    const activeId = activeIdOf(host);
    const snapshot = activeId ? this.snapshotFor(activeId, host, lists) : null;

    return { lists, activeId, snapshot };
  }

  async setActiveList(id: string): Promise<void> {
    const host = await this.hostWatchlist;
    host?.setActiveList(id);
  }

  private hostLists(host: HostWatchlist | null): Record<string, ListSummary> {
    const lists: Record<string, ListSummary> = {};

    if (host) {
      const all = host.getAllLists();
      for (const [key, value] of Object.entries(all ?? {})) {
        if (!value) continue;
        const id = String(key);
        lists[id] = { id, title: normalizeTitle(value.title) };
      }
    }

    return lists;
  }

  private snapshotFor(
    listId: string,
    host: HostWatchlist | null,
    lists: Record<string, ListSummary>,
  ): ListSnapshot | null {
    const symbols = host?.getList(listId) ?? null;
    const summary = lists[listId];

    if (!summary && (symbols === null || symbols.length === 0)) return null;

    return {
      id: listId,
      title: summary?.title ?? "Untitled",
      symbols: symbols ?? [],
    };
  }
}

function activeIdOf(host: HostWatchlist | null): string | null {
  const active = host?.getActiveListId();
  if (active === null || active === undefined || active === "") return null;
  return String(active);
}

function normalizeTitle(title: unknown): string {
  return typeof title === "string" && title.trim() ? title.trim() : "Untitled";
}
