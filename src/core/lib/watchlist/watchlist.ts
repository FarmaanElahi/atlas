import type { ChartWidget, HostWatchlist } from "../../../../types/chart";

/** Host-read API exposed at `window.atlasWatchlist` once the chart is ready. */
export class WatchList {
  private readonly hostWatchlist: Promise<HostWatchlist | null>;

  constructor(widget: ChartWidget) {
    this.hostWatchlist = Promise.resolve(widget.watchList?.() ?? null);
  }

  async getAllLists() {
    const host = await this.hostWatchlist;
    return this.hostLists(host);
  }

  async getActiveListId() {
    const host = await this.hostWatchlist;
    return activeIdOf(host);
  }

  async getList(id?: string) {
    const host = await this.hostWatchlist;
    const listId = id ?? activeIdOf(host);
    if (!listId) return null;

    const lists = this.hostLists(host);
    return this.snapshotFor(listId, host, lists);
  }

  async setActiveList(id: string) {
    const host = await this.hostWatchlist;
    host?.setActiveList(id);
  }

  private hostLists(host: HostWatchlist | null) {
    const all = host?.getAllLists() ?? {};

    return Object.fromEntries(
      Object.entries(all)
        .filter(([, value]) => value)
        .map(([key, value]) => [
          String(key),
          { id: String(key), title: normalizeTitle(value?.title) },
        ]),
    );
  }

  private snapshotFor(
    listId: string,
    host: HostWatchlist | null,
    lists: ReturnType<WatchList["hostLists"]>,
  ) {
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

function activeIdOf(host: HostWatchlist | null) {
  const active = host?.getActiveListId();
  if (active === null || active === undefined || active === "") return null;
  return String(active);
}

function normalizeTitle(title: unknown) {
  return typeof title === "string" && title.trim() ? title.trim() : "Untitled";
}
