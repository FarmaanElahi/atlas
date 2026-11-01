import type {
  ColorName,
  ComboDefinition,
  ListSnapshot,
  ListSummary,
} from "../../../types/watchlist";
import { onChartWidget } from "../patch/tradingview";
import { UnsupportedError } from "./unsupported-error";

export class Watchlist {
  private readonly ready: Promise<void>;
  private readonly markReady: () => void;
  private readonly combos = new Map<string, ComboDefinition>();
  private host: any = null;
  private attaching = false;
  private activeComboId: string | null = null;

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
    const lists: Record<string, ListSummary> = {};

    if (host) {
      const all = host.getAllLists() as Record<string, any> | null;
      for (const [id, value] of Object.entries(all ?? {})) {
        if (!value) continue;
        const title = normalizeTitle(value.title);
        const color = colorForTitle(title);
        lists[id] = {
          id,
          title: color ?? title,
          kind: "host",
          color,
        };
      }
    }

    for (const combo of this.combos.values()) {
      lists[combo.id] = {
        id: combo.id,
        title: combo.title,
        kind: "combo",
        memberListIds: [...combo.memberListIds],
      };
    }

    return lists;
  }

  async getList(id?: string): Promise<ListSnapshot | null> {
    const listId = id ?? (await this.getActiveListId());
    if (!listId) return null;

    const combo = this.combos.get(listId);
    if (combo) return this.comboSnapshot(combo);

    const lists = await this.getAllLists();
    const summary = lists[listId];
    if (!summary) return null;

    const host = await this.ensureHost();
    if (!host) return null;

    return {
      ...summary,
      symbols: host.getList(listId) ?? [],
    };
  }

  async getActiveListId(): Promise<string | null> {
    const host = await this.ensureHost();
    const lists = await this.getAllLists();
    const active = this.activeComboId ?? host?.getActiveListId() ?? null;

    if (active && lists[active]) return active;
    return Object.keys(lists)[0] ?? null;
  }

  async setActiveList(id: string): Promise<void> {
    if (this.combos.has(id)) {
      this.activeComboId = id;
      return;
    }

    const host = await this.ensureHost();
    if (!host) return;

    host.setActiveList(id);
    this.activeComboId = null;
  }

  async updateList(id: string, symbols: string[]): Promise<void> {
    const host = await this.ensureHost();
    if (!host) return;
    if (this.combos.has(id)) throw new UnsupportedError("Combo lists are read-only.");

    host.updateList(id, symbols);
  }

  async createList(
    title?: string,
    symbols?: string[],
    listId?: string,
  ): Promise<ListSnapshot | null> {
    const host = await this.ensureHost();
    if (!host) return null;

    const created = host.createList(title, symbols, listId);
    if (!created) return null;

    const titleValue = normalizeTitle(created.title);
    const color = colorForTitle(titleValue);
    return {
      id: created.id,
      title: color ?? titleValue,
      kind: "host",
      color,
      symbols: created.symbols ?? [],
    };
  }

  async renameList(id: string, title: string): Promise<void> {
    const host = await this.ensureHost();
    if (!host) return;
    if (this.combos.has(id)) {
      throw new UnsupportedError("Use updateCombo to rename a combo list.");
    }

    host.renameList(id, title);
  }

  async deleteList(id: string): Promise<void> {
    const host = await this.ensureHost();
    if (!host) return;
    if (this.combos.has(id)) throw new UnsupportedError("Use deleteCombo to delete a combo list.");

    host.deleteList(id);
  }

  async saveList(list: { id: string; title: string; symbols: string[] }): Promise<boolean> {
    const host = await this.ensureHost();
    if (!host) return false;
    if (this.combos.has(list.id)) throw new UnsupportedError("Combo lists are read-only.");

    return host.saveList(list) === true;
  }

  async getCombo(id: string): Promise<ComboDefinition | null> {
    const combo = this.combos.get(id);
    return combo ? { ...combo, memberListIds: [...combo.memberListIds] } : null;
  }

  async createCombo(title: string, memberListIds: string[]): Promise<ComboDefinition> {
    void title;
    void memberListIds;
    throw new UnsupportedError("Combo lists are not implemented until PR3.");
  }

  async updateCombo(
    id: string,
    patch: { title?: string; memberListIds?: string[] },
  ): Promise<void> {
    void id;
    void patch;
    throw new UnsupportedError("Combo lists are not implemented until PR3.");
  }

  async deleteCombo(id: string): Promise<void> {
    void id;
    throw new UnsupportedError("Combo lists are not implemented until PR3.");
  }

  async getFavorites(): Promise<string[]> {
    throw new UnsupportedError("Favorites are not implemented until PR3.");
  }

  async setFavorites(ids: string[]): Promise<void> {
    void ids;
    throw new UnsupportedError("Favorites are not implemented until PR3.");
  }

  async getSymbolColor(symbol: string): Promise<ColorName | null> {
    void symbol;
    throw new UnsupportedError("Colored lists are not implemented until PR3.");
  }

  async setSymbolColor(symbol: string, color: ColorName | null): Promise<void> {
    void symbol;
    void color;
    throw new UnsupportedError("Colored lists are not implemented until PR3.");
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
      await this.waitForChart(widget);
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

  // watchList() calls into the chart's inner API; it throws if the chart is not ready yet.
  private async waitForChart(widget: any): Promise<void> {
    if (!widget) return;

    if (typeof widget.chartReady === "function") {
      try {
        const ready = widget.chartReady();
        if (ready && typeof ready.then === "function") {
          await ready;
          return;
        }
      } catch (error) {
        console.warn("[atlas:watchlist] chartReady failed", error);
      }
    }

    if (typeof widget.onChartReady === "function") {
      await new Promise<void>((resolve) => {
        widget.onChartReady(() => resolve());
      });
    }
  }

  private async comboSnapshot(combo: ComboDefinition): Promise<ListSnapshot> {
    const host = await this.ensureHost();
    const lists = await this.getAllLists();
    const candidates: string[] = [];

    for (const id of combo.memberListIds) {
      const summary = lists[id];
      if (!summary || summary.kind === "combo") continue;
      for (const symbol of host?.getList(id) ?? []) {
        if (!symbol.startsWith("###")) candidates.push(symbol);
      }
    }

    const resolved = (await window.atlasSymbols?.resolveMany(candidates)) ?? [];
    const bySymbol = new Map(resolved.map((item) => [item.symbol, item]));
    const symbols: string[] = [];
    const seen = new Set<string>();

    for (const symbol of candidates) {
      const key = bySymbol.get(symbol)?.ticker ?? symbol;
      if (seen.has(key)) continue;
      seen.add(key);
      symbols.push(symbol);
    }

    return {
      id: combo.id,
      title: combo.title,
      kind: "combo",
      symbols,
      memberListIds: [...combo.memberListIds],
    };
  }
}

function normalizeTitle(title: unknown): string {
  return typeof title === "string" && title.trim() ? title.trim() : "Watchlist";
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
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

function colorForTitle(title: string): ColorName | undefined {
  const normalized = title.trim().toLowerCase();
  return WATCHLIST_COLORS.find((color) => color.toLowerCase() === normalized);
}
