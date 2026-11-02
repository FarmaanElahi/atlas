import type {
  ColorName,
  ListSnapshot,
  ListSummary,
  WatchlistPageData,
} from "../../../../types/watchlist";
import { onChartWidget } from "../../patch/tradingview";
import { deferred, whenChartReady } from "../chart-lifecycle";

export class Watchlist {
  private readonly ready: Promise<void>;
  private readonly markReady: () => void;
  private host: any = null;
  private attaching = false;

  constructor() {
    const ready = deferred();
    this.ready = ready.promise;
    this.markReady = ready.resolve;

    onChartWidget((widget) => {
      void this.attach(widget);
    });
  }

  async getAllLists(): Promise<Record<string, ListSummary>> {
    const host = await this.ensureHost();
    return this.hostLists(host);
  }

  async getActiveListId(): Promise<string | null> {
    const host = await this.ensureHost();
    return activeIdOf(host);
  }

  async getList(id?: string): Promise<ListSnapshot | null> {
    const host = await this.ensureHost();
    const listId = id ?? activeIdOf(host);
    if (!listId) return null;

    const lists = this.hostLists(host);
    return this.snapshotFor(listId, host, lists);
  }

  async getPageData(): Promise<WatchlistPageData> {
    const host = await this.ensureHost();
    const lists = this.hostLists(host);
    const activeId = activeIdOf(host);
    const snapshot = activeId ? this.snapshotFor(activeId, host, lists) : null;

    return { lists, activeId, snapshot };
  }

  async setActiveList(id: string): Promise<void> {
    const host = await this.ensureHost();
    if (!host) return;

    host.setActiveList(id);
  }

  onListChanged(): any {
    return this.host?.onListChanged?.() ?? null;
  }

  onActiveListChanged(): any {
    return this.host?.onActiveListChanged?.() ?? null;
  }

  onListAdded(): any {
    return this.host?.onListAdded?.() ?? null;
  }

  onListRemoved(): any {
    return this.host?.onListRemoved?.() ?? null;
  }

  onListRenamed(): any {
    return this.host?.onListRenamed?.() ?? null;
  }

  private async attach(widget: any): Promise<void> {
    if (this.attaching) return;
    this.attaching = true;

    try {
      if (typeof widget.watchList !== "function") return;
      await whenChartReady(widget);
      const result = widget.watchList();
      const host = result && typeof result.then === "function" ? await result : result;
      if (host) this.host = host;
    } catch (error) {
      console.warn("[atlas:watchlist] Host watchlist is unavailable", error);
    } finally {
      this.markReady();
    }
  }

  private async ensureHost(): Promise<any> {
    await this.ready;
    return this.host;
  }

  private hostLists(host: any): Record<string, ListSummary> {
    const lists: Record<string, ListSummary> = {};

    if (host) {
      const all = host.getAllLists() as Record<string, any> | null;
      for (const [key, value] of Object.entries(all ?? {})) {
        if (!value) continue;
        const id = String(key);
        lists[id] = summaryFor(id, value);
      }
    }

    return lists;
  }

  private snapshotFor(
    listId: string,
    host: any,
    lists: Record<string, ListSummary>,
  ): ListSnapshot | null {
    const symbols = host?.getList?.(listId);
    const summary = lists[listId];

    if (!summary && (symbols === null || symbols === undefined || symbols.length === 0)) {
      return null;
    }

    const base: ListSummary = summary ?? {
      id: listId,
      title: "Untitled",
      kind: "host",
    };

    return {
      ...base,
      id: listId,
      symbols: symbols ?? [],
    };
  }
}

function activeIdOf(host: any): string | null {
  const active = host?.getActiveListId?.();
  if (active === null || active === undefined || active === "") return null;
  return String(active);
}

function summaryFor(id: string, value: any): ListSummary {
  const title = normalizeTitle(value?.title);
  const color = colorForTitle(title);

  return {
    id,
    title: color ?? title,
    kind: "host",
    color,
  };
}

function normalizeTitle(title: unknown): string {
  return typeof title === "string" && title.trim() ? title.trim() : "Untitled";
}

function colorForTitle(title: string): ColorName | undefined {
  const normalized = title.trim().toLowerCase();
  return WATCHLIST_COLORS.find((color) => color.toLowerCase() === normalized);
}

const WATCHLIST_COLORS: readonly ColorName[] = [
  "Red",
  "Blue",
  "Green",
  "Yellow",
  "Purple",
  "Cyan",
  "Pink",
];
