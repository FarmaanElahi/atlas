import type { ChartWidget, HostWatchlist } from "../../../../types/chart";

/** Host-read API exposed at `window.atlasWatchlist` once the chart is ready. */
export class WatchList {
  private readonly hostWatchlist: Promise<HostWatchlist | null>;

  constructor(widget: ChartWidget) {
    this.hostWatchlist = widget.watchList?.() ?? Promise.resolve(null);
  }

  async getAllLists() {
    const host = await this.hostWatchlist;
    return host?.getAllLists() ?? {};
  }

  async getActiveListId() {
    const host = await this.hostWatchlist;
    return host?.getActiveListId() ?? null;
  }

  async getList(id: string) {
    const host = await this.hostWatchlist;
    return host?.getList(id) ?? null;
  }

  async setActiveList(id: string) {
    const host = await this.hostWatchlist;
    host?.setActiveList(id);
  }
}
