import { PageBridgeClient } from "../bridge/page-bridge";
import type { StorageApi } from "../storage/storage";
import {
  CHARTINK_ACTIVE_SCAN_KEY,
  CHARTINK_REQUEST,
  CHARTINK_RESPONSE,
  CHARTINK_RPC_TIMEOUT_MS,
  CHARTINK_SCANS_KEY,
  CHARTINK_SHOW_ONLY_HALAL_KEY,
  CHARTINK_SHORTCUT_GROUPS_KEY,
  chartInkBindingsKey,
} from "./protocol";
import { parseChartInkScanUrl } from "./parser";
import type {
  ChartInkAddScanInput,
  ChartInkSnapshot,
  ChartInkState,
  ExternalScan,
  ShortcutBindings,
  ShortcutGroup,
  ShortcutToggleResult,
} from "./types";

function emptyState(): ChartInkState {
  return {
    scans: [],
    activeScanId: null,
    status: "idle",
    columns: [],
    rows: [],
    updatedAt: null,
    error: null,
    showOnlyHalal: false,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function cloneScan(scan: ExternalScan): ExternalScan {
  return {
    ...scan,
    hiddenColumns: [...scan.hiddenColumns],
    columnWidths: { ...scan.columnWidths },
  };
}

function cloneState(state: ChartInkState): ChartInkState {
  return {
    ...state,
    scans: state.scans.map(cloneScan),
    columns: state.columns.map((column) => ({ ...column })),
    rows: state.rows.map((row) => ({
      ...row,
      platform: row.platform ? { ...row.platform } : null,
      values: { ...row.values },
    })),
  };
}

function normalizeScans(value: unknown): ExternalScan[] {
  if (!Array.isArray(value)) return [];

  const scans: ExternalScan[] = [];
  const ids = new Set<string>();
  const externalIds = new Set<string>();

  for (const item of value) {
    if (!isRecord(item)) continue;
    if (item.type !== "chartink") continue;

    const id = typeof item.id === "string" ? item.id.trim() : "";
    const name = typeof item.name === "string" ? item.name.trim() : "";
    const url = typeof item.url === "string" ? item.url.trim() : "";
    const externalId = typeof item.externalId === "string" ? item.externalId.trim() : "";
    const slug = typeof item.slug === "string" ? item.slug.trim() : "";
    if (!id || !name || !url || !externalId || !slug) continue;
    if (ids.has(id) || externalIds.has(externalId)) continue;

    const hiddenColumns = Array.isArray(item.hiddenColumns)
      ? [...new Set(item.hiddenColumns.filter((key): key is string => typeof key === "string"))]
      : [];
    const columnWidths: Record<string, number> = {};
    if (isRecord(item.columnWidths)) {
      for (const [key, width] of Object.entries(item.columnWidths)) {
        if (typeof width !== "number" || !Number.isFinite(width) || width <= 0) continue;
        columnWidths[key] = width;
      }
    }

    scans.push({
      id,
      type: "chartink",
      name,
      url,
      externalId,
      slug,
      hiddenColumns,
      columnWidths,
    });
    ids.add(id);
    externalIds.add(externalId);
  }

  return scans;
}

function normalizeGroups(value: unknown): ShortcutGroup[] {
  if (!Array.isArray(value)) return [];

  const groups: ShortcutGroup[] = [];
  const usedKeys = new Set<number>();

  for (const item of value) {
    if (!isRecord(item)) continue;
    const id = typeof item.id === "string" ? item.id.trim() : "";
    if (!id) continue;

    const keys: number[] = [];
    if (Array.isArray(item.keys)) {
      for (const key of item.keys) {
        if (!Number.isInteger(key) || key < 1 || key > 9 || usedKeys.has(key)) continue;
        usedKeys.add(key);
        keys.push(key);
      }
    }
    keys.sort((a, b) => a - b);
    groups.push({ id, keys });
  }

  return groups;
}

function normalizeBindings(value: unknown): ShortcutBindings {
  if (!isRecord(value)) return {};

  const bindings: ShortcutBindings = {};
  for (const [key, listId] of Object.entries(value)) {
    const numeric = Number(key);
    if (!Number.isInteger(numeric) || numeric < 1 || numeric > 9) continue;
    if (typeof listId !== "string" || !listId.trim()) continue;
    bindings[key] = listId;
  }
  return bindings;
}

function activeIdFrom(value: unknown, scans: ExternalScan[]): string | null {
  const id = typeof value === "string" ? value.trim() : "";
  if (id && scans.some((scan) => scan.id === id)) return id;
  return scans[0]?.id ?? null;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Main-world ChartInk API.
 *
 * Saved scans and shortcut groups are configuration. A scan result is a
 * one-request snapshot: it lives only in this object and is replaced by the
 * next refresh. Nothing in this class writes a result to extension storage.
 */
export class ChartInkApi {
  readonly ready: Promise<void>;

  private readonly bridge = new PageBridgeClient({
    requestType: CHARTINK_REQUEST,
    responseType: CHARTINK_RESPONSE,
    idPrefix: "atlas-chartink",
    timeoutMs: CHARTINK_RPC_TIMEOUT_MS,
  });
  private readonly listeners = new Set<(state: ChartInkState) => void>();
  private state = emptyState();
  private groups: ShortcutGroup[] = [];
  private bindings: ShortcutBindings = {};
  private refreshPromise: Promise<ChartInkState> | null = null;

  constructor(
    private readonly storage: StorageApi,
    private readonly host = window.location.host,
  ) {
    this.ready = this.load();
  }

  getState(): ChartInkState {
    return cloneState(this.state);
  }

  getScans(): ExternalScan[] {
    return this.state.scans.map(cloneScan);
  }

  getActiveScan(): ExternalScan | null {
    const active = this.state.activeScanId;
    if (!active) return null;
    const scan = this.state.scans.find((item) => item.id === active);
    return scan ? cloneScan(scan) : null;
  }

  getShortcutGroups(): ShortcutGroup[] {
    return this.groups.map((group) => ({ ...group, keys: [...group.keys] }));
  }

  getShortcutBindings(): ShortcutBindings {
    return { ...this.bindings };
  }

  subscribe(listener: (state: ChartInkState) => void): () => void {
    this.listeners.add(listener);
    queueMicrotask(() => {
      if (!this.listeners.has(listener)) return;
      try {
        listener(this.getState());
      } catch (error) {
        console.warn("[atlas:chartink] listener failed", error);
      }
    });

    return () => {
      this.listeners.delete(listener);
    };
  }

  async addScan(input: ChartInkAddScanInput): Promise<ExternalScan> {
    await this.ready;
    const name = input.name.trim();
    if (!name) throw new Error("Give the scan a name.");
    const requested = parseChartInkScanUrl(input.url);

    const duplicate = this.state.scans.find((scan) => scan.url === requested.url);
    if (duplicate) throw new Error("That ChartInk scan is already saved.");

    const snapshot = await this.run(requested.url);
    if (this.state.scans.some((scan) => scan.externalId === snapshot.externalId)) {
      throw new Error("That ChartInk scan is already saved.");
    }

    const scan: ExternalScan = {
      id: crypto.randomUUID(),
      type: "chartink",
      name,
      url: requested.url,
      externalId: snapshot.externalId,
      slug: snapshot.slug,
      hiddenColumns: [],
      columnWidths: {},
    };

    this.state = {
      ...this.state,
      scans: [...this.state.scans, scan],
      activeScanId: scan.id,
    };
    await this.persistScans();
    await this.persistActiveScan();
    this.applySnapshot(snapshot);
    return cloneScan(scan);
  }

  async renameScan(id: string, name: string): Promise<void> {
    await this.ready;
    const nextName = name.trim();
    if (!nextName) throw new Error("The scan name cannot be empty.");

    const scan = this.state.scans.find((item) => item.id === id);
    if (!scan) throw new Error("That scan is no longer saved.");

    this.state = {
      ...this.state,
      scans: this.state.scans.map((item) => (item.id === id ? { ...item, name: nextName } : item)),
    };
    await this.persistScans();
    this.emit();
  }

  async removeScan(id: string): Promise<void> {
    await this.ready;
    const scan = this.state.scans.find((item) => item.id === id);
    if (!scan) return;

    const scans = this.state.scans.filter((item) => item.id !== id);
    const activeScanId =
      this.state.activeScanId === id ? (scans[0]?.id ?? null) : this.state.activeScanId;

    this.state = {
      ...this.state,
      scans,
      activeScanId,
      columns: activeScanId === this.state.activeScanId ? this.state.columns : [],
      rows: activeScanId === this.state.activeScanId ? this.state.rows : [],
      updatedAt: activeScanId === this.state.activeScanId ? this.state.updatedAt : null,
      status: activeScanId === this.state.activeScanId ? this.state.status : "idle",
      error: activeScanId === this.state.activeScanId ? this.state.error : null,
    };
    await this.persistScans();
    await this.persistActiveScan();
    this.emit();
  }

  async setActiveScan(id: string): Promise<void> {
    await this.ready;
    if (!this.state.scans.some((scan) => scan.id === id)) {
      throw new Error("That scan is no longer saved.");
    }
    if (this.state.activeScanId === id) return;

    this.state = {
      ...this.state,
      activeScanId: id,
      columns: [],
      rows: [],
      updatedAt: null,
      status: "idle",
      error: null,
    };
    await this.persistActiveScan();
    this.emit();
  }

  async refresh(): Promise<ChartInkState> {
    await this.ready;
    const scan = this.getActiveScan();
    if (!scan) {
      this.state = { ...this.state, status: "idle", error: null };
      this.emit();
      return this.getState();
    }
    if (this.refreshPromise) return this.refreshPromise;

    this.state = { ...this.state, status: "loading", error: null };
    this.emit();

    this.refreshPromise = this.run(scan.url)
      .then((snapshot) => {
        this.applySnapshot(snapshot);
        return this.getState();
      })
      .catch((error: unknown) => {
        this.state = { ...this.state, status: "error", error: messageOf(error) };
        this.emit();
        return this.getState();
      })
      .finally(() => {
        this.refreshPromise = null;
      });

    return this.refreshPromise;
  }

  async setColumnVisibility(key: string, visible: boolean): Promise<void> {
    await this.ready;
    const active = this.getActiveScan();
    if (!active) return;

    const hidden = new Set(active.hiddenColumns);
    if (visible) hidden.delete(key);
    else hidden.add(key);

    this.state = {
      ...this.state,
      scans: this.state.scans.map((scan) =>
        scan.id === active.id ? { ...scan, hiddenColumns: [...hidden] } : scan,
      ),
    };
    await this.persistScans();
    this.emit();
  }

  async setShowOnlyHalal(value: boolean): Promise<void> {
    await this.ready;
    if (this.state.showOnlyHalal === value) return;

    this.state = { ...this.state, showOnlyHalal: value };
    await this.storage.set(CHARTINK_SHOW_ONLY_HALAL_KEY, value);
    this.emit();
  }

  async setColumnWidths(widths: Record<string, number>): Promise<void> {
    await this.ready;
    const active = this.getActiveScan();
    if (!active) return;

    const normalized: Record<string, number> = {};
    for (const [key, width] of Object.entries(widths)) {
      if (!Number.isFinite(width) || width <= 0) continue;
      normalized[key] = width;
    }

    this.state = {
      ...this.state,
      scans: this.state.scans.map((scan) =>
        scan.id === active.id ? { ...scan, columnWidths: normalized } : scan,
      ),
    };
    await this.persistScans();
    this.emit();
  }

  async saveShortcutConfiguration(
    groups: ShortcutGroup[],
    bindings: ShortcutBindings,
  ): Promise<void> {
    await this.ready;
    const normalizedGroups = normalizeGroups(groups);
    const keys = new Set(normalizedGroups.flatMap((group) => group.keys));
    if (keys.size !== normalizedGroups.reduce((size, group) => size + group.keys.length, 0)) {
      throw new Error("A number key can belong to only one group.");
    }

    const normalizedBindings: ShortcutBindings = {};
    const listIds = new Set<string>();
    for (const [key, listId] of Object.entries(bindings)) {
      const numeric = Number(key);
      if (!keys.has(numeric)) continue;
      if (!listId.trim()) throw new Error(`Choose a watchlist for key ${key}.`);
      if (listIds.has(listId)) throw new Error("A watchlist can be mapped only once.");
      listIds.add(listId);
      normalizedBindings[key] = listId;
    }

    for (const key of keys) {
      if (!normalizedBindings[String(key)]) {
        throw new Error(`Choose a watchlist for key ${key}.`);
      }
    }

    await this.storage.set(CHARTINK_SHORTCUT_GROUPS_KEY, normalizedGroups);
    if (Object.keys(normalizedBindings).length) {
      await this.storage.set(chartInkBindingsKey(this.host), normalizedBindings);
    } else {
      await this.storage.remove(chartInkBindingsKey(this.host));
    }

    this.groups = normalizedGroups;
    this.bindings = normalizedBindings;
  }

  async toggleShortcut(key: number, hostSymbol: string): Promise<ShortcutToggleResult> {
    await this.ready;
    const symbol = hostSymbol.trim();
    if (!Number.isInteger(key) || key < 1 || key > 9 || !symbol) {
      return { action: "not-configured", key };
    }

    const group = this.groups.find((item) => item.keys.includes(key));
    const targetId = this.bindings[String(key)];
    if (!group || !targetId) return { action: "not-configured", key };

    const watchlist = window.atlasWatchlist;
    if (!watchlist) return { action: "unavailable", key };

    const lists = await watchlist.getAllLists();
    const target = lists[targetId];
    if (!target || target.kind !== "host" || target.color) {
      return { action: "unavailable", key };
    }

    const memberIds = group.keys
      .map((memberKey) => this.bindings[String(memberKey)])
      .filter((id): id is string => !!id && id !== targetId);
    const contains = (id: string) => lists[id]?.symbols?.includes(symbol) ?? false;
    const fromId = memberIds.find(contains);
    const fromListTitle = fromId ? lists[fromId]?.title : undefined;
    const targetHas = contains(targetId);

    if (targetHas && !fromId) {
      await watchlist.removeSymbolFromList(targetId, symbol);
      return {
        action: "removed",
        key,
        listId: targetId,
        listTitle: target.title,
      };
    }

    for (const id of memberIds) {
      if (!contains(id)) continue;
      await watchlist.removeSymbolFromList(id, symbol);
    }

    if (!targetHas) {
      const added = await watchlist.addSymbolToList(targetId, symbol);
      if (!added && !(await watchlist.getList(targetId))?.includes(symbol)) {
        throw new Error("Could not add the symbol to that watchlist.");
      }
    }

    if (fromListTitle) {
      return {
        action: "moved",
        key,
        listId: targetId,
        listTitle: target.title,
        fromListTitle,
      };
    }

    return {
      action: "added",
      key,
      listId: targetId,
      listTitle: target.title,
    };
  }

  /** Test and page teardown; normal consumers never need this. */
  dispose(): void {
    this.bridge.dispose();
    this.listeners.clear();
  }

  private async load(): Promise<void> {
    try {
      const [scansValue, activeValue, groupsValue, bindingsValue, showOnlyHalalValue] =
        await Promise.all([
          this.storage.get<unknown>(CHARTINK_SCANS_KEY),
          this.storage.get<unknown>(CHARTINK_ACTIVE_SCAN_KEY),
          this.storage.get<unknown>(CHARTINK_SHORTCUT_GROUPS_KEY),
          this.storage.get<unknown>(chartInkBindingsKey(this.host)),
          this.storage.get<unknown>(CHARTINK_SHOW_ONLY_HALAL_KEY),
        ]);

      const scans = normalizeScans(scansValue);
      this.groups = normalizeGroups(groupsValue);
      this.bindings = normalizeBindings(bindingsValue);
      this.state = {
        ...this.state,
        scans,
        activeScanId: activeIdFrom(activeValue, scans),
        showOnlyHalal: showOnlyHalalValue === true,
      };
      this.emit();
    } catch (error) {
      this.state = {
        ...this.state,
        status: "error",
        error: `Could not load ChartInk settings: ${messageOf(error)}`,
      };
      this.emit();
    }
  }

  private async run(url: string): Promise<ChartInkSnapshot> {
    return this.bridge.request<ChartInkSnapshot>({ url }, { timeoutMs: CHARTINK_RPC_TIMEOUT_MS });
  }

  private applySnapshot(snapshot: ChartInkSnapshot): void {
    this.state = {
      ...this.state,
      status: "ready",
      columns: snapshot.columns,
      rows: snapshot.rows,
      updatedAt: snapshot.fetchedAt,
      error: null,
    };
    this.emit();
  }

  private async persistScans(): Promise<void> {
    await this.storage.set(CHARTINK_SCANS_KEY, this.state.scans);
  }

  private async persistActiveScan(): Promise<void> {
    await this.storage.set(CHARTINK_ACTIVE_SCAN_KEY, this.state.activeScanId);
  }

  private emit(): void {
    for (const listener of this.listeners) {
      try {
        listener(this.getState());
      } catch (error) {
        console.warn("[atlas:chartink] listener failed", error);
      }
    }
  }
}
