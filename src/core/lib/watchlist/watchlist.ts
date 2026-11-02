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

export interface ListSummary {
  id: string;
  title: string;
  kind: "host" | "combo";
  symbols?: string[];
  color?: ColorName;
  memberListIds?: string[];
}

export type WatchlistStorage = Pick<StorageApi, "get" | "set" | "subscribe">;

export function watchlistStorageKey(kind: "combos" | "favorites" | "lastColor"): string {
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
      lists[combo.id] = {
        id: combo.id,
        title: combo.title,
        kind: "combo",
        memberListIds: [...combo.memberListIds],
      };
    }

    return lists;
  }

  async getActiveListId(): Promise<string | null> {
    const combos = await this.loadCombos();
    if (this.activeComboId && combos[this.activeComboId]) {
      return this.activeComboId;
    }

    this.activeComboId = null;
    const host = await this.hostWatchlist;
    return host?.getActiveListId() ?? null;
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
    const value = await this.storage.get<unknown>(watchlistStorageKey("favorites"));
    return normalizeIds(value);
  }

  async setFavorites(ids: string[]): Promise<void> {
    await this.storage.set(watchlistStorageKey("favorites"), normalizeIds(ids));
  }

  async getLastColor(): Promise<ColorName | null> {
    const value = await this.storage.get<unknown>(watchlistStorageKey("lastColor"));
    return COLOR_NAMES.find((color) => color === value) ?? null;
  }

  async setLastColor(color: ColorName): Promise<void> {
    if (!COLOR_NAMES.includes(color)) throw new Error(`Unknown color: ${color}`);
    await this.storage.set(watchlistStorageKey("lastColor"), color);
  }

  onCombosChanged(listener: (combos: Record<string, ComboDefinition>) => void): () => void {
    const key = watchlistStorageKey("combos");
    return this.storage.subscribe((changes) => {
      const change = changes[key];
      if (change) listener(parseCombos(change.newValue));
    });
  }

  onFavoritesChanged(listener: (ids: string[]) => void): () => void {
    const key = watchlistStorageKey("favorites");
    return this.storage.subscribe((changes) => {
      const change = changes[key];
      if (change) listener(normalizeIds(change.newValue));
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
    if (color !== null && !COLOR_NAMES.includes(color)) {
      throw new Error(`Unknown color: ${color}`);
    }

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
    return this.hostEvent((host) => host.onListChanged(), listener);
  }

  onActiveListChanged(listener: () => void): () => void {
    return this.hostEvent((host) => host.onActiveListChanged(), listener);
  }

  onListAdded(listener: (id: string, symbols: string[]) => void): () => void {
    return this.hostEvent((host) => host.onListAdded(), listener);
  }

  onListRemoved(listener: (id: string) => void): () => void {
    return this.hostEvent((host) => host.onListRemoved(), listener);
  }

  onListRenamed(listener: (id: string, oldTitle: string, newTitle: string) => void): () => void {
    return this.hostEvent((host) => host.onListRenamed(), listener);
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
    const value = await this.storage.get<unknown>(watchlistStorageKey("combos"));
    return parseCombos(value);
  }

  private async saveCombos(combos: Record<string, ComboDefinition>): Promise<void> {
    await this.storage.set(watchlistStorageKey("combos"), combos);
  }

  private validateMembers(host: HostWatchlist, ids: string[]): string[] {
    const members = normalizeIds(ids);
    const hostLists = host.getAllLists() ?? {};

    for (const id of members) {
      if (!(id in hostLists)) throw new Error(`Unknown host list: ${id}`);
    }

    return members;
  }

  private async assertHostList(id: string): Promise<void> {
    const combos = await this.loadCombos();
    if (combos[id]) throw new Error("Combo lists are read-only.");
  }
}

function summaryForHost(id: string, entry: HostWatchlistEntry): ListSummary {
  const title = entry.title ?? "Untitled";
  const summary: ListSummary = { id, title, kind: "host" };

  if (entry.symbols) summary.symbols = [...entry.symbols];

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

function normalizeIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];

  const seen = new Set<string>();
  const ids: string[] = [];
  for (const item of value) {
    if (typeof item !== "string" || !item || seen.has(item)) continue;
    seen.add(item);
    ids.push(item);
  }

  return ids;
}

function parseCombos(value: unknown): Record<string, ComboDefinition> {
  if (!isRecord(value)) return {};

  const combos: Record<string, ComboDefinition> = {};
  for (const [id, raw] of Object.entries(value)) {
    if (!isRecord(raw)) continue;

    const title = typeof raw.title === "string" && raw.title.trim() ? raw.title : id;
    combos[id] = {
      id,
      title,
      memberListIds: normalizeIds(raw.memberListIds),
    };
  }

  return combos;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
