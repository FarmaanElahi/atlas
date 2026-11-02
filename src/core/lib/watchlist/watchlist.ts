import type {
  ColorName,
  ComboDefinition,
  ListSnapshot,
  ListSummary,
  WatchlistPageData,
} from "../../../../types/watchlist";
import { onChartWidget } from "../../patch/tradingview";
import { deferred, whenChartReady } from "../chart-lifecycle";
import { UnsupportedError } from "../unsupported-error";

export class Watchlist {
  private readonly ready: Promise<void>;
  private readonly markReady: () => void;
  private readonly combos = new Map<string, ComboDefinition>();
  private readonly aliases = new Map<string, string>();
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
    return this.hostLists(host);
  }

  async getActiveListId(): Promise<string | null> {
    const host = await this.ensureHost();
    return this.currentActiveId(host);
  }

  async getList(id?: string): Promise<ListSnapshot | null> {
    const host = await this.ensureHost();
    const listId = id ?? this.currentActiveId(host);
    if (!listId) return null;

    const lists = this.hostLists(host);
    return this.snapshotFor(listId, host, lists);
  }

  async getPageData(): Promise<WatchlistPageData> {
    const host = await this.ensureHost();
    const lists = this.hostLists(host);
    const activeId = this.currentActiveId(host);
    const snapshot = activeId ? await this.snapshotFor(activeId, host, lists) : null;

    return { lists, activeId, snapshot };
  }

  async setActiveList(id: string): Promise<void> {
    if (this.combos.has(id)) {
      this.activeComboId = id;
      return;
    }

    const host = await this.ensureHost();
    if (!host) return;

    host.setActiveList(this.resolveId(id));
    this.activeComboId = null;
  }

  async updateList(id: string, symbols: string[]): Promise<void> {
    if (this.combos.has(id)) throw new UnsupportedError("Combo lists are read-only.");

    const host = await this.ensureHost();
    if (!host) return;

    host.updateList(this.resolveId(id), symbols);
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

    const createdId = String(created.id);
    const titleValue = normalizeTitle(created.title ?? title);
    const color = colorForTitle(titleValue);
    const createdSymbols = created.symbols ?? symbols ?? [];

    // The host may publish this under the provisional id and re-key it later.
    // Reconcile in the background and keep the provisional id usable through aliases.
    this.reconcileCreatedList(host, createdId, titleValue, createdSymbols, listId);

    return {
      id: createdId,
      title: color ?? titleValue,
      kind: "host",
      color,
      symbols: createdSymbols,
    };
  }

  async renameList(id: string, title: string): Promise<void> {
    if (this.combos.has(id)) {
      throw new UnsupportedError("Use updateCombo to rename a combo list.");
    }

    const host = await this.ensureHost();
    if (!host) return;

    host.renameList(this.resolveId(id), title);
  }

  async deleteList(id: string): Promise<void> {
    if (this.combos.has(id)) throw new UnsupportedError("Use deleteCombo to delete a combo list.");

    const host = await this.ensureHost();
    if (!host) return;

    host.deleteList(this.resolveId(id));
    this.aliases.delete(id);
  }

  async saveList(list: { id: string; title: string; symbols: string[] }): Promise<boolean> {
    if (this.combos.has(list.id)) throw new UnsupportedError("Combo lists are read-only.");

    const host = await this.ensureHost();
    if (!host) return false;

    return host.saveList({ ...list, id: this.resolveId(list.id) }) === true;
  }

  async getCombo(id: string): Promise<ComboDefinition | null> {
    const combo = this.combos.get(id);
    return combo ? { ...combo, memberListIds: [...combo.memberListIds] } : null;
  }

  createCombo(title: string, memberListIds: string[]): Promise<ComboDefinition>;
  async createCombo(): Promise<ComboDefinition> {
    throw new UnsupportedError("Combo lists are not implemented until PR3.");
  }

  updateCombo(id: string, patch: { title?: string; memberListIds?: string[] }): Promise<void>;
  async updateCombo(): Promise<void> {
    throw new UnsupportedError("Combo lists are not implemented until PR3.");
  }

  deleteCombo(id: string): Promise<void>;
  async deleteCombo(): Promise<void> {
    throw new UnsupportedError("Combo lists are not implemented until PR3.");
  }

  async getFavorites(): Promise<string[]> {
    throw new UnsupportedError("Favorites are not implemented until PR3.");
  }

  setFavorites(ids: string[]): Promise<void>;
  async setFavorites(): Promise<void> {
    throw new UnsupportedError("Favorites are not implemented until PR3.");
  }

  getSymbolColor(symbol: string): Promise<ColorName | null>;
  async getSymbolColor(): Promise<ColorName | null> {
    throw new UnsupportedError("Colored lists are not implemented until PR3.");
  }

  setSymbolColor(symbol: string, color: ColorName | null): Promise<void>;
  async setSymbolColor(): Promise<void> {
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

  private currentActiveId(host: any): string | null {
    return this.activeComboId ?? activeIdOf(host);
  }

  private resolveId(id: string): string {
    return this.aliases.get(id) ?? id;
  }

  private reconcileCreatedList(
    host: any,
    createdId: string,
    title: string,
    symbols: string[],
    customId?: string,
  ): void {
    const subscription = host?.onListAdded?.();
    if (!subscription?.subscribe) return;

    const cleanup = (): void => {
      try {
        subscription.unsubscribe?.(null, listener);
      } catch (error) {
        console.warn("[atlas:watchlist] Could not unsubscribe from list-added events", error);
      }
    };

    const listener = (): void => {
      queueMicrotask(() => {
        try {
          const all = host.getAllLists() as Record<string, any> | null;
          const candidates = Object.entries(all ?? {}).filter(([id, value]) => {
            if (!value || id === createdId) return false;
            if (customId && String(id) === String(customId)) return true;
            return normalizeTitle(value.title) === title && sameSymbols(value.symbols, symbols);
          });

          if (candidates.length !== 1) return;

          const persisted = candidates[0]?.[0];
          if (!persisted) return;

          this.aliases.set(createdId, String(persisted));
          cleanup();
        } catch (error) {
          console.warn("[atlas:watchlist] Could not reconcile the created list", error);
        }
      });
    };

    try {
      subscription.subscribe(null, listener);
    } catch (error) {
      console.warn("[atlas:watchlist] Could not subscribe to list-added events", error);
    }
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

  private async snapshotFor(
    listId: string,
    host: any,
    lists: Record<string, ListSummary>,
  ): Promise<ListSnapshot | null> {
    const combo = this.combos.get(listId);
    if (combo) return this.comboSnapshot(combo, host, lists);

    const hostId = this.resolveId(listId);
    const symbols = host?.getList?.(hostId);
    const summary = lists[hostId] ?? lists[listId];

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

  private comboSnapshot(
    combo: ComboDefinition,
    host: any,
    lists: Record<string, ListSummary>,
  ): ListSnapshot {
    const symbols: string[] = [];
    const seen = new Set<string>();

    for (const id of combo.memberListIds) {
      const summary = lists[id];
      if (!summary || summary.kind === "combo") continue;

      for (const symbol of host?.getList?.(id) ?? []) {
        if (symbol.startsWith("###") || seen.has(symbol)) continue;
        seen.add(symbol);
        symbols.push(symbol);
      }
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

function sameSymbols(value: unknown, symbols: string[]): boolean {
  if (!Array.isArray(value) || value.length !== symbols.length) return false;
  return value.every((item, index) => item === symbols[index]);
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
