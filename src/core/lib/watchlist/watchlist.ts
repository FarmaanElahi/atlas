import type { StorageApi } from "@atlas/core/lib/storage/storage";
import type {
  ChartWidget,
  HostSubscription,
  HostWatchlist,
  HostWatchlistEntry,
} from "@atlas/types/chart";

const STORAGE_PREFIX = "atlas.watchlist.v1";

export const COLOR_NAMES = ["Red", "Blue", "Green", "Yellow", "Purple", "Cyan", "Pink"] as const;

export type ColorName = (typeof COLOR_NAMES)[number];

export interface ComboDefinition {
  id: string;
  title: string;
  memberListIds: string[];
}

export interface ComboPatch {
  title?: string;
  memberListIds?: string[];
}

export interface WatchlistColumnVisibility {
  last: boolean;
  change: boolean;
  changePercent: boolean;
  turnover: boolean;
}

export type WatchlistColumnKey = keyof WatchlistColumnVisibility;

export interface WatchlistColumnWidths {
  symbol: number;
  last: number;
  change: number;
  changePercent: number;
  turnover: number;
}

export interface WatchlistSettings {
  columns: WatchlistColumnVisibility;
  columnWidths: WatchlistColumnWidths;
}

export const DEFAULT_WATCHLIST_COLUMNS: WatchlistColumnVisibility = {
  last: true,
  change: true,
  changePercent: true,
  turnover: true,
};

export const DEFAULT_WATCHLIST_SETTINGS: WatchlistSettings = {
  columns: { ...DEFAULT_WATCHLIST_COLUMNS },
  columnWidths: {
    symbol: 95,
    last: 54,
    change: 44,
    changePercent: 44,
    turnover: 49,
  },
};

export interface ListSummary {
  id: string;
  title: string;
  kind: "host" | "combo";
  symbols?: string[];
  color?: ColorName;
  memberListIds?: string[];
  /** Visible symbols, excluding section headings. */
  count?: number;
}

export type WatchlistStorage = Pick<StorageApi, "get" | "set" | "subscribe">;

export function watchlistStorageKey(
  kind: "combos" | "favorites" | "lastColor" | "settings",
): string {
  return `${STORAGE_PREFIX}.${window.location.host}.${kind}`;
}

export function colorForTitle(title: string | undefined): ColorName | null {
  const normalized = title?.trim().toLowerCase();
  if (!normalized) return null;

  return COLOR_NAMES.find((color) => color.toLowerCase() === normalized) ?? null;
}

/** Host-read and Atlas-owned list API exposed at `window.atlasWatchlist`. */
export class WatchList {
  private readonly hostWatchlist: Promise<HostWatchlist | null>;
  private readonly storage: WatchlistStorage;
  private activeComboId: string | null = null;

  constructor(widget: ChartWidget, storage: WatchlistStorage) {
    this.hostWatchlist = widget.watchList?.() ?? Promise.resolve(null);
    this.storage = storage;
  }

  async getAllLists(): Promise<Record<string, ListSummary>> {
    const combos = await this.loadCombos();
    const host = await this.hostWatchlist;
    const lists: Record<string, ListSummary> = {};

    for (const [key, entry] of Object.entries(host?.getAllLists() ?? {})) {
      const id = String(key);
      lists[id] = summaryForHost(id, entry);
    }

    for (const combo of Object.values(combos)) {
      const memberSymbols = combo.memberListIds.flatMap((id) => lists[id]?.symbols ?? []);
      lists[combo.id] = {
        id: combo.id,
        title: combo.title,
        kind: "combo",
        memberListIds: [...combo.memberListIds],
        count: comboUnion(memberSymbols).length,
      };
    }

    return lists;
  }

  async getActiveListId(): Promise<string | null> {
    if (this.activeComboId) {
      const combos = await this.loadCombos();
      if (combos[this.activeComboId]) return this.activeComboId;
      this.activeComboId = null;
    }

    const host = await this.hostWatchlist;
    const active = host?.getActiveListId();
    return active === undefined || active === null ? null : String(active);
  }

  async getList(id: string): Promise<string[] | null> {
    const combos = await this.loadCombos();
    const combo = combos[id];
    if (combo) {
      const host = await this.hostWatchlist;
      if (!host) return [];

      const symbols = combo.memberListIds.flatMap((memberId) => host.getList(memberId) ?? []);
      return comboUnion(symbols);
    }

    const host = await this.hostWatchlist;
    return host?.getList(id) ?? null;
  }

  async setActiveList(id: string): Promise<void> {
    const combos = await this.loadCombos();
    if (combos[id]) {
      this.activeComboId = id;
      return;
    }

    const host = await this.hostWatchlist;
    host?.setActiveList(id);
    this.activeComboId = null;
  }

  async getCombo(id: string): Promise<ComboDefinition | null> {
    const combos = await this.loadCombos();
    const combo = combos[id];
    return combo ? cloneCombo(combo) : null;
  }

  async createCombo(title: string, memberListIds: string[]): Promise<ComboDefinition> {
    const host = await this.hostWatchlist;
    if (!host) throw new Error("Host watchlist is unavailable.");

    const members = this.validateMembers(host, memberListIds);
    const combos = await this.loadCombos();
    const hostLists = host.getAllLists() ?? {};

    let id: string;
    do {
      id = `combo-${crypto.randomUUID()}`;
    } while (combos[id] || hostLists[id]);

    const combo: ComboDefinition = {
      id,
      title: title.trim() || "Combo",
      memberListIds: members,
    };
    combos[id] = combo;
    await this.saveCombos(combos);

    return cloneCombo(combo);
  }

  async updateCombo(id: string, patch: ComboPatch): Promise<void> {
    const combos = await this.loadCombos();
    const current = combos[id];
    if (!current) throw new Error(`Combo not found: ${id}`);

    let memberListIds = current.memberListIds;
    if (patch.memberListIds !== undefined) {
      const host = await this.hostWatchlist;
      if (!host) throw new Error("Host watchlist is unavailable.");
      memberListIds = this.validateMembers(host, patch.memberListIds);
    }

    const title = patch.title === undefined ? current.title : patch.title.trim() || current.title;
    combos[id] = { ...current, title, memberListIds };
    await this.saveCombos(combos);
  }

  async deleteCombo(id: string): Promise<void> {
    const combos = await this.loadCombos();
    if (!combos[id]) return;

    delete combos[id];
    await this.saveCombos(combos);
    if (this.activeComboId === id) this.activeComboId = null;
  }

  async getFavorites(): Promise<string[]> {
    const ids = await this.storage.get<string[]>(watchlistStorageKey("favorites"));
    return uniqueIds(ids ?? []);
  }

  async setFavorites(ids: string[]): Promise<void> {
    await this.storage.set(watchlistStorageKey("favorites"), uniqueIds(ids));
  }

  getLastColor(): Promise<ColorName | null> {
    return this.storage.get<ColorName>(watchlistStorageKey("lastColor"));
  }

  async setLastColor(color: ColorName): Promise<void> {
    await this.storage.set(watchlistStorageKey("lastColor"), color);
  }

  async getSettings(): Promise<WatchlistSettings> {
    const value = await this.storage.get<StoredWatchlistSettings>(watchlistStorageKey("settings"));
    return normalizeSettings(value);
  }

  async updateSettings(patch: Partial<WatchlistSettings>): Promise<WatchlistSettings> {
    const current = await this.getSettings();
    const settings: WatchlistSettings = {
      ...current,
      ...patch,
      columns: { ...(patch.columns ?? current.columns) },
      columnWidths: { ...(patch.columnWidths ?? current.columnWidths) },
    };
    await this.storage.set(watchlistStorageKey("settings"), settings);
    return settings;
  }

  onSettingsChanged(listener: (settings: WatchlistSettings) => void): () => void {
    const key = watchlistStorageKey("settings");
    return this.storage.subscribe((changes) => {
      const change = changes[key];
      if (!change) return;

      const value = change.newValue as StoredWatchlistSettings | undefined;
      listener(normalizeSettings(value));
    });
  }

  onCombosChanged(listener: (combos: Record<string, ComboDefinition>) => void): () => void {
    const key = watchlistStorageKey("combos");
    return this.storage.subscribe((changes) => {
      const change = changes[key];
      if (!change) return;

      const combos = change.newValue as Record<string, ComboDefinition> | undefined;
      listener(combos ?? {});
    });
  }

  onFavoritesChanged(listener: (ids: string[]) => void): () => void {
    const key = watchlistStorageKey("favorites");
    return this.storage.subscribe((changes) => {
      const change = changes[key];
      if (!change) return;

      const ids = change.newValue as string[] | undefined;
      listener(uniqueIds(ids ?? []));
    });
  }

  async createList(
    title: string,
    symbols: string[] = [],
    listId?: string,
  ): Promise<ListSummary | null> {
    const host = await this.hostWatchlist;
    if (!host) return null;

    const created = host.createList(title, [...symbols], listId);
    if (!created) return null;

    return summaryForHost(String(created.id), created);
  }

  async updateList(id: string, symbols: string[]): Promise<void> {
    await this.assertHostList(id);

    const host = await this.hostWatchlist;
    host?.updateList(id, [...symbols]);
  }

  async renameList(id: string, title: string): Promise<void> {
    await this.assertHostList(id);

    const host = await this.hostWatchlist;
    host?.renameList(id, title);
  }

  async deleteList(id: string): Promise<void> {
    await this.assertHostList(id);

    const host = await this.hostWatchlist;
    host?.deleteList(id);
  }

  async saveList(list: { id: string; title: string; symbols: string[] }): Promise<boolean> {
    await this.assertHostList(list.id);

    const host = await this.hostWatchlist;
    return host?.saveList({ ...list, symbols: [...list.symbols] }) ?? false;
  }

  async addSymbol(symbol: string): Promise<boolean> {
    const listId = await this.activeHostListId();
    const host = await this.hostWatchlist;
    if (!host) throw new Error("Host watchlist is unavailable.");

    const symbols = host.getList(listId) ?? [];
    if (symbols.some((item) => sameSymbol(item, symbol))) return false;

    host.updateList(listId, [...symbols, symbol]);
    return true;
  }

  async addSymbolToList(listId: string, symbol: string): Promise<boolean> {
    const combos = await this.loadCombos();
    if (combos[listId]) throw new Error("Combo lists are read-only.");

    const host = await this.hostWatchlist;
    if (!host) throw new Error("Host watchlist is unavailable.");

    const target = host.getAllLists()?.[listId];
    if (!target) return false;

    const symbols = host.getList(listId) ?? [];
    if (symbols.some((item) => sameSymbol(item, symbol))) return false;

    const color = colorForTitle(target.title);
    if (color) {
      await this.setSymbolColor(symbol, color);
      return true;
    }

    host.updateList(listId, [...symbols, symbol]);
    return true;
  }

  async removeSymbolFromList(listId: string, symbol: string): Promise<boolean> {
    const combos = await this.loadCombos();
    if (combos[listId]) throw new Error("Combo lists are read-only.");

    const host = await this.hostWatchlist;
    if (!host) throw new Error("Host watchlist is unavailable.");

    const symbols = host.getList(listId) ?? [];
    const match = symbols.find((item) => sameSymbol(item, symbol));
    if (!match) return false;

    host.updateList(
      listId,
      symbols.filter((item) => item !== match),
    );
    return true;
  }

  async removeSymbol(symbol: string): Promise<boolean> {
    const listId = await this.activeHostListId();
    const host = await this.hostWatchlist;
    if (!host) throw new Error("Host watchlist is unavailable.");

    const symbols = host.getList(listId) ?? [];
    const match = symbols.find((item) => sameSymbol(item, symbol));
    if (!match) return false;

    host.updateList(
      listId,
      symbols.filter((item) => item !== match),
    );
    return true;
  }

  async getSymbolColor(symbol: string): Promise<ColorName | null> {
    const host = await this.hostWatchlist;
    if (!host) return null;

    const lists = Object.values(host.getAllLists() ?? {});
    for (const color of COLOR_NAMES) {
      const found = lists.some(
        (list) => colorForTitle(list.title) === color && list.symbols?.includes(symbol),
      );
      if (found) return color;
    }

    return null;
  }

  async setSymbolColor(symbol: string, color: ColorName | null): Promise<void> {
    const host = await this.hostWatchlist;
    if (!host) return;

    const lists = host.getAllLists() ?? {};
    const colored = Object.entries(lists).filter(([, list]) => colorForTitle(list.title) !== null);

    let target: { id: string; entry: HostWatchlistEntry } | null = null;
    if (color) {
      const found = colored.find(([, list]) => colorForTitle(list.title) === color);
      if (found) {
        target = { id: String(found[0]), entry: found[1] };
      } else {
        // Create the list with the symbol already in it. Host updates to a
        // list created in the same tick are not visible yet.
        const created = host.createList(color, [symbol]);
        if (!created) throw new Error(`Could not create the ${color} list.`);
        target = { id: String(created.id), entry: created };
      }
    }

    for (const [id, list] of colored) {
      if (target?.id === id) continue;

      const symbols = list.symbols ?? [];
      if (symbols.includes(symbol)) {
        host.updateList(
          id,
          symbols.filter((item) => item !== symbol),
        );
      }
    }

    if (!target) return;

    const symbols = target.entry.symbols ?? host.getList(target.id) ?? [];
    if (!symbols.includes(symbol)) {
      host.updateList(target.id, [...symbols, symbol]);
    }
  }

  onListChanged(listener: (id: string) => void): () => void {
    // The host can pass numeric list ids even though the API surface is string.
    return this.hostEvent(
      (host) => host.onListChanged(),
      (id) => listener(String(id)),
    );
  }

  onActiveListChanged(listener: () => void): () => void {
    return this.hostEvent((host) => host.onActiveListChanged(), listener);
  }

  onListAdded(listener: (id: string, symbols: string[]) => void): () => void {
    return this.hostEvent(
      (host) => host.onListAdded(),
      (id, symbols) => listener(String(id), symbols),
    );
  }

  onListRemoved(listener: (id: string) => void): () => void {
    return this.hostEvent(
      (host) => host.onListRemoved(),
      (id) => listener(String(id)),
    );
  }

  onListRenamed(listener: (id: string, oldTitle: string, newTitle: string) => void): () => void {
    return this.hostEvent(
      (host) => host.onListRenamed(),
      (id, oldTitle, newTitle) => listener(String(id), oldTitle, newTitle),
    );
  }

  private hostEvent<TArgs extends unknown[]>(
    select: (host: HostWatchlist) => HostSubscription<TArgs>,
    listener: (...args: TArgs) => void,
  ): () => void {
    let active = true;
    let cleanup: (() => void) | null = null;

    void this.hostWatchlist
      .then((host) => {
        if (!active || !host) return;

        const subscription = select(host);
        const member = (...args: TArgs) => listener(...args);
        subscription.subscribe(null, member);
        cleanup = () => {
          try {
            subscription.unsubscribe(null, member);
          } catch (error) {
            console.warn("[atlas:watchlist] Could not unsubscribe from a host event", error);
          }
        };
      })
      .catch((error) => {
        console.warn("[atlas:watchlist] Could not subscribe to a host event", error);
      });

    return () => {
      active = false;
      cleanup?.();
      cleanup = null;
    };
  }

  private async loadCombos(): Promise<Record<string, ComboDefinition>> {
    const combos = await this.storage.get<Record<string, ComboDefinition>>(
      watchlistStorageKey("combos"),
    );
    return combos ?? {};
  }

  private async saveCombos(combos: Record<string, ComboDefinition>): Promise<void> {
    await this.storage.set(watchlistStorageKey("combos"), combos);
  }

  private validateMembers(host: HostWatchlist, ids: string[]): string[] {
    const members = uniqueIds(ids);
    const hostLists = host.getAllLists() ?? {};

    for (const id of members) {
      if (!(id in hostLists)) throw new Error(`Unknown host list: ${id}`);
    }

    return members;
  }

  private async activeHostListId(): Promise<string> {
    const id = await this.getActiveListId();
    if (!id) throw new Error("No active watchlist.");

    const combos = await this.loadCombos();
    if (combos[id]) throw new Error("Combo lists are read-only.");
    return id;
  }

  private async assertHostList(id: string): Promise<void> {
    const combos = await this.loadCombos();
    if (combos[id]) throw new Error("Combo lists are read-only.");
  }
}

type StoredWatchlistSettings = Partial<WatchlistSettings> & { showQuotes?: boolean };

function normalizeSettings(value: StoredWatchlistSettings | null | undefined): WatchlistSettings {
  const { showQuotes, ...stored } = value ?? {};
  const columns = stored.columns
    ? { ...DEFAULT_WATCHLIST_COLUMNS, ...stored.columns }
    : showQuotes === false
      ? { last: false, change: false, changePercent: false, turnover: false }
      : { ...DEFAULT_WATCHLIST_COLUMNS };

  const width = (value: number | undefined, fallback: number): number =>
    typeof value === "number" && Number.isFinite(value) && value > 0 ? value : fallback;

  return {
    columns,
    columnWidths: {
      symbol: width(stored.columnWidths?.symbol, DEFAULT_WATCHLIST_SETTINGS.columnWidths.symbol),
      last: width(stored.columnWidths?.last, DEFAULT_WATCHLIST_SETTINGS.columnWidths.last),
      change: width(stored.columnWidths?.change, DEFAULT_WATCHLIST_SETTINGS.columnWidths.change),
      changePercent: width(
        stored.columnWidths?.changePercent,
        DEFAULT_WATCHLIST_SETTINGS.columnWidths.changePercent,
      ),
      turnover: width(
        stored.columnWidths?.turnover,
        DEFAULT_WATCHLIST_SETTINGS.columnWidths.turnover,
      ),
    },
  };
}

function sameSymbol(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

function summaryForHost(id: string, entry: HostWatchlistEntry): ListSummary {
  const title = entry.title ?? "Untitled";
  const summary: ListSummary = { id, title, kind: "host" };

  if (entry.symbols) {
    summary.symbols = [...entry.symbols];
    summary.count = entry.symbols.filter(
      (symbol) => !symbol.startsWith("###") && symbol.trim().length > 0,
    ).length;
  }

  const color = colorForTitle(title);
  if (color) summary.color = color;

  return summary;
}

function comboUnion(symbols: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const symbol of symbols) {
    if (symbol.startsWith("###") || seen.has(symbol)) continue;
    seen.add(symbol);
    result.push(symbol);
  }

  return result;
}

function cloneCombo(combo: ComboDefinition): ComboDefinition {
  return { ...combo, memberListIds: [...combo.memberListIds] };
}

function uniqueIds(ids: string[]): string[] {
  return [...new Set(ids)];
}
