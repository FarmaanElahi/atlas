<script lang="ts">
  import { onMount, tick } from "svelte";
  import { SvelteMap, SvelteSet } from "svelte/reactivity";
  import {
    DEFAULT_WATCHLIST_SETTINGS,
    colorForTitle,
    type ColorName,
    type WatchList,
    type WatchlistColumnKey,
    type WatchlistColumnWidths,
    type WatchlistSettings,
  } from "@atlas/core/lib/watchlist/watchlist";
  import type { EarningsEvent } from "@atlas/core/lib/earnings/types";
  import { isEarningsWithinTradingSessions } from "@atlas/core/lib/earnings/flag";
  import { SubscriptionBag } from "@atlas/core/lib/watchlist/subscriptions";
  import { normalizeHalalSymbol } from "@atlas/core/lib/halal/parser";
  import type { HalalStockResult } from "@atlas/core/lib/halal/types";
  import { getSymbolCache } from "@atlas/core/lib/symbols/symbol-cache";
  import type { SymbolInfo } from "@atlas/types/chart";
  import WatchlistAddSection from "./WatchlistAddSection.svelte";
  import WatchlistAddSymbol from "./WatchlistAddSymbol.svelte";
  import WatchlistContextMenu from "./WatchlistContextMenu.svelte";
  import WatchlistConfirm from "./WatchlistConfirm.svelte";
  import WatchlistCreateCombo from "./WatchlistCreateCombo.svelte";
  import WatchlistCreateList from "./WatchlistCreateList.svelte";
  import WatchlistFavorites from "./WatchlistFavorites.svelte";
  import WatchlistHeader from "./WatchlistHeader.svelte";
  import WatchlistTable from "./WatchlistTable.svelte";
  import { sortWatchlistSymbols } from "./sort";
  import type {
    WatchlistRow,
    WatchlistSortKey,
    WatchlistSortState,
    WatchlistSortValues,
    WatchlistStatus,
  } from "./types";

  let root: HTMLDivElement;
  let lists = $state<Awaited<ReturnType<WatchList["getAllLists"]>>>({});
  let activeId = $state<Awaited<ReturnType<WatchList["getActiveListId"]>>>(null);
  let symbols = $state<string[]>([]);
  let loading = $state(true);
  let error = $state("");
  let menuOpen = $state(false);
  let overflowOpen = $state(false);
  let createListOpen = $state(false);
  let createComboOpen = $state(false);
  let createListSymbol: string | null = null;
  let renameListOpen = $state(false);
  let editComboOpen = $state(false);
  let deleteTarget = $state<{
    id: string;
    title: string;
    kind: "host" | "combo";
  } | null>(null);
  let addSectionOpen = $state(false);
  let sectionAfterSymbol: string | null = null;
  let activeSymbol = $state<string | null>(null);
  let pendingSymbol: string | null = null;
  let selectedRowSymbol: string | null = null;
  let favorites = $state<string[]>([]);
  let settings = $state<WatchlistSettings>(DEFAULT_WATCHLIST_SETTINGS);
  let addOpen = $state(false);
  let contextMenu = $state<{ symbol: string; x: number; y: number } | null>(null);
  let sort = $state<WatchlistSortState | null>(null);
  let sortSnapshot = $state<string[] | null>(null);
  let sortedListId: string | null = null;

  const collapsedByList = new SvelteMap<string, SvelteSet<string>>();
  const emptyCollapsed = new SvelteSet<string>();
  let generation = 0;
  let symbolsRequest = 0;
  let chartCleanup: (() => void) | null = null;
  let settingsWrite: Promise<void> = Promise.resolve();

  let halalStatuses = $state<Record<string, HalalStockResult>>({});
  let earningsEvents = $state<EarningsEvent[]>([]);

  function resolvedHalalSymbol(info: SymbolInfo | null, fallback: string): string | null {
    const exchange = typeof info?.exchange === "string" ? info.exchange.trim().toUpperCase() : "";
    if (exchange && exchange !== "NSE") return null;

    const candidate = info && typeof info.sym === "string" ? info.sym : (info?.name ?? fallback);
    return normalizeHalalSymbol(candidate) ?? normalizeHalalSymbol(fallback);
  }

  function halalSymbolFor(symbol: string): string | null {
    return resolvedHalalSymbol(getSymbolCache()?.get(symbol) ?? null, symbol);
  }

  let rows = $derived(buildRows(symbols, collapsedFor(activeId)));
  let symbolCount = $derived(symbols.filter((item) => !item.startsWith("###")).length);
  let halalSymbolsKey = $derived.by(() => {
    const unique: Record<string, true> = {};
    for (const row of rows) {
      if (row.kind !== "symbol" || row.hidden) continue;
      const symbol = halalSymbolFor(row.symbol);
      if (symbol) unique[symbol] = true;
    }
    return Object.keys(unique).sort().join("\0");
  });
  $effect(() => {
    const key = halalSymbolsKey;
    const api = window.atlasHalalStocks;
    if (!api) {
      halalStatuses = {};
      return;
    }
    if (!key) {
      halalStatuses = {};
      return;
    }

    const aliases: Record<string, string> = {};
    for (const row of rows) {
      if (row.kind !== "symbol" || row.hidden) continue;
      const symbol = halalSymbolFor(row.symbol);
      if (symbol) aliases[row.symbol] = symbol;
    }

    let active = true;
    void api
      .check(key.split("\0"))
      .then((results) => {
        if (!active) return;
        const bySymbol = new Map(results.map((result) => [result.symbol, result]));
        const next: Record<string, HalalStockResult> = {};
        for (const [raw, lookup] of Object.entries(aliases)) {
          const result = bySymbol.get(lookup);
          if (result) next[raw] = result;
        }
        halalStatuses = next;
      })
      .catch((error: unknown) => {
        if (active) console.warn("[atlas:halal] watchlist status lookup failed", error);
      });

    return () => {
      active = false;
    };
  });
  let earningsDates = $derived.by(() => {
    const dates: Record<string, string> = {};
    for (const event of earningsEvents) {
      if (event.exchange !== "NSE") continue;
      if (!isEarningsWithinTradingSessions(event.dateKey)) continue;
      const current = dates[event.tradingSymbol];
      if (!current || event.dateKey < current) dates[event.tradingSymbol] = event.dateKey;
    }

    const flags: Record<string, string> = {};
    for (const row of rows) {
      if (row.kind !== "symbol") continue;
      const ticker = halalSymbolFor(row.symbol);
      const dateKey = ticker ? dates[ticker] : undefined;
      if (dateKey) flags[row.symbol] = dateKey;
    }
    return flags;
  });

  let symbolColors = $derived.by(() => {
    const colors = new SvelteMap<string, ColorName>();
    for (const list of Object.values(lists)) {
      if (list.kind !== "host" || !list.color) continue;
      for (const symbol of list.symbols ?? []) colors.set(symbol, list.color);
    }
    return colors;
  });
  let activeSummary = $derived(activeId ? lists[activeId] : undefined);
  let addSymbolDisabled = $derived(activeId ? lists[activeId]?.kind === "combo" : true);
  let canDeleteSymbols = $derived(!!activeId && lists[activeId]?.kind !== "combo");
  let canSort = $derived(!!activeId && lists[activeId]?.kind === "host");
  let status: WatchlistStatus = $derived(
    error
      ? "error"
      : loading
        ? "loading"
        : Object.keys(lists).length
          ? activeId
            ? "ready"
            : "no-active"
          : "empty",
  );

  $effect(() => {
    const id = activeId;
    if (sortedListId === id) return;

    // The sorted host order persists; the arrow and restore snapshot are
    // session-only per list.
    sortedListId = id;
    sort = null;
    sortSnapshot = null;
  });

  function api(): WatchList | null {
    return window.atlasWatchlist ?? null;
  }

  function titleFor(id: string | null): string {
    if (!id) return "Watchlist";
    return lists[id]?.title ?? "Watchlist";
  }

  function collapsedFor(listId: string | null): SvelteSet<string> {
    return (listId ? collapsedByList.get(listId) : undefined) ?? emptyCollapsed;
  }

  function collapseSet(listId: string): SvelteSet<string> {
    let set = collapsedByList.get(listId);
    if (!set) {
      set = new SvelteSet();
      collapsedByList.set(listId, set);
    }
    return set;
  }

  function buildRows(symbols: string[], collapsed: SvelteSet<string>): WatchlistRow[] {
    const next: WatchlistRow[] = [];
    const occurrences: Record<string, number> = {};
    let hidden = false;
    let sectionIndex = 0;

    for (const item of symbols) {
      if (item.startsWith("###")) {
        const title = item.slice(3).trim() || "Section";
        const key = `${sectionIndex}:${title.trim().toLowerCase()}`;
        sectionIndex += 1;
        hidden = collapsed.has(key);
        next.push({ kind: "section", key, title, collapsed: hidden });
        continue;
      }

      const normalized = item.trim().toLowerCase();
      const occurrence = occurrences[normalized] ?? 0;
      occurrences[normalized] = occurrence + 1;
      next.push({
        kind: "symbol",
        key: `${occurrence}:${normalized}`,
        symbol: item,
        hidden,
      });
    }

    return next;
  }

  function toggleSection(key: string): void {
    const listId = activeId;
    if (!listId) return;

    const collapsed = collapseSet(listId);
    if (collapsed.has(key)) collapsed.delete(key);
    else collapsed.add(key);
  }

  async function deleteSection(key: string): Promise<void> {
    const watchlist = api();
    const listId = activeId;
    if (!watchlist || !listId || activeSummary?.kind !== "host") return;

    const separator = key.indexOf(":");
    const sectionIndex = Number(key.slice(0, separator));
    if (!Number.isInteger(sectionIndex) || sectionIndex < 0) return;

    try {
      const current = (await watchlist.getList(listId)) ?? [];
      let seen = 0;
      let removed = false;
      const next: string[] = [];

      for (const item of current) {
        if (item.startsWith("###")) {
          if (seen === sectionIndex) {
            seen += 1;
            removed = true;
            continue;
          }
          seen += 1;
        }
        next.push(item);
      }

      if (!removed) return;

      await watchlist.updateList(listId, next);
      setSymbols(next);

      // Keep collapse state attached to the same section after indices shift.
      const collapsed = collapseSet(listId);
      for (const item of [...collapsed]) {
        const split = item.indexOf(":");
        const index = Number(item.slice(0, split));
        if (index === sectionIndex) collapsed.delete(item);
        else if (index > sectionIndex) {
          collapsed.delete(item);
          collapsed.add(`${index - 1}${item.slice(split)}`);
        }
      }
    } catch (error) {
      console.warn("[atlas:watchlist] Could not delete section", error);
    }
  }

  function readChartSymbol(): string | null {
    try {
      const chart = window.__atlas_tv?.activeChart?.();
      const symbol = chart?.symbol?.();
      return typeof symbol === "string" && symbol.trim() ? symbol : null;
    } catch (error) {
      console.warn("[atlas:watchlist] Could not read the chart symbol", error);
      return null;
    }
  }

  async function resolveSymbols(next: string[]): Promise<void> {
    const cache = getSymbolCache();
    if (!cache) return;

    const unique = new SvelteMap<string, string>();
    for (const item of next) {
      if (item.startsWith("###")) continue;
      const symbol = item.trim();
      if (symbol) unique.set(symbol.toLowerCase(), symbol);
    }

    await Promise.all([...unique.values()].map((symbol) => cache.resolve(symbol)));
  }

  async function loadPage(expectedId?: string): Promise<void> {
    const watchlist = api();
    if (!watchlist) {
      loading = false;
      error = "Watchlist API is not available.";
      return;
    }

    const gen = ++generation;
    if (!Object.keys(lists).length) loading = true;

    try {
      const nextLists = await watchlist.getAllLists();
      const nextActiveId = await watchlist.getActiveListId();
      const nextSymbols = nextActiveId ? await watchlist.getList(nextActiveId) : [];
      await resolveSymbols(nextSymbols ?? []);
      if (gen !== generation) return;

      if (expectedId && nextActiveId !== expectedId) {
        loading = false;
        error = "The host did not switch watchlists.";
        return;
      }

      error = "";
      lists = nextLists;
      if (activeId !== nextActiveId) selectedRowSymbol = null;
      activeId = nextActiveId;
      setSymbols(nextSymbols ?? []);
      activeSymbol = readChartSymbol();
      loading = false;
    } catch (reason) {
      if (gen !== generation) return;
      loading = false;
      error = reason instanceof Error ? reason.message : "Could not load the watchlist.";
    }
  }

  async function refreshLists(): Promise<void> {
    const watchlist = api();
    if (!watchlist) return;

    try {
      lists = await watchlist.getAllLists();
      if (activeId && lists[activeId]?.kind === "host") syncActiveListSymbols();
    } catch (error) {
      console.warn("[atlas:watchlist] Could not refresh list metadata", error);
    }
  }

  async function refreshActiveList(): Promise<void> {
    const watchlist = api();
    if (!watchlist) return;

    try {
      const nextActiveId = await watchlist.getActiveListId();
      const nextSymbols = nextActiveId ? await watchlist.getList(nextActiveId) : [];
      await resolveSymbols(nextSymbols ?? []);
      if (activeId !== nextActiveId) selectedRowSymbol = null;
      activeId = nextActiveId;
      setSymbols(nextSymbols ?? []);
      if (nextActiveId && !lists[nextActiveId]) await refreshLists();
    } catch (error) {
      console.warn("[atlas:watchlist] Could not refresh the active list", error);
    }
  }

  async function loadSettings(): Promise<void> {
    const watchlist = api();
    if (!watchlist) return;

    try {
      settings = await watchlist.getSettings();
    } catch (error) {
      console.warn("[atlas:watchlist] Could not load settings", error);
    }
  }

  function persistSettings(patch: Partial<WatchlistSettings>): Promise<void> {
    settingsWrite = settingsWrite.then(async () => {
      const watchlist = api();
      if (!watchlist) return;

      try {
        settings = await watchlist.updateSettings(patch);
        error = "";
      } catch (reason) {
        error = reason instanceof Error ? reason.message : "Could not update settings.";
      }
    });
    return settingsWrite;
  }

  function updateSettings(patch: Partial<WatchlistSettings>): Promise<void> {
    return persistSettings(patch);
  }

  function resizeColumns(columnWidths: WatchlistColumnWidths): void {
    settings = { ...settings, columnWidths };
    void updateSettings({ columnWidths });
  }

  function toggleColumn(column: WatchlistColumnKey): void {
    const columns = { ...settings.columns, [column]: !settings.columns[column] };
    settings = { ...settings, columns };

    if (sort?.key === column) sort = null;

    void updateSettings({ columns });
  }

  async function captureSortValues(
    key: WatchlistSortKey,
    sourceSymbols: string[],
  ): Promise<WatchlistSortValues> {
    const values: WatchlistSortValues = {};

    if (key === "color") {
      const watchlist = api();
      if (!watchlist) return values;

      // Color sorting only distinguishes colored from uncolored symbols.
      // Colored symbols are members of any host list with a color name.
      const allLists = await watchlist.getAllLists();
      const colored = new SvelteSet<string>();
      for (const list of Object.values(allLists)) {
        if (!list.color) continue;
        for (const symbol of list.symbols ?? []) colored.add(symbol);
      }

      for (const symbol of sourceSymbols) {
        if (!symbol.startsWith("###")) values[symbol] = colored.has(symbol) ? 1 : 0;
      }
      return values;
    }

    for (const row of root.querySelectorAll<HTMLElement>(".atlas-watchlist__row")) {
      const symbol = row.dataset.symbol;
      if (!symbol) continue;

      if (key === "symbol") {
        values[symbol] = row.dataset.sortSymbol ?? symbol;
        continue;
      }

      const cell = row.querySelector<HTMLElement>(`.atlas-watchlist__quote[data-column="${key}"]`);
      const raw = cell?.dataset.sortValue;
      values[symbol] = raw === undefined || raw === "" ? null : Number(raw);
    }

    return values;
  }

  async function cycleSort(key: WatchlistSortKey): Promise<void> {
    const watchlist = api();
    if (!watchlist || !activeId || lists[activeId]?.kind === "combo") return;

    // Color sorting cycles ascending, descending, then back to unsorted.
    if (key === "color" && sort?.key === "color" && sort.direction === "desc" && sortSnapshot) {
      await restoreSortOrder();
      return;
    }

    const direction = sort?.key === key && sort.direction === "asc" ? "desc" : "asc";
    const snapshot = sortSnapshot ?? [...symbols];

    try {
      const values = await captureSortValues(key, symbols);
      const next = sortWatchlistSymbols(symbols, { key, direction }, values);

      // Sorting is applied to the host list itself. The members are unchanged;
      // only their order is written back and persists across reloads.
      await watchlist.updateList(activeId, next);
      setSymbols(next);
      sortSnapshot = snapshot;
      sort = { key, direction };
    } catch (error) {
      console.warn("[atlas:watchlist] Could not sort the watchlist", error);
    }
  }

  async function restoreSortOrder(): Promise<void> {
    const watchlist = api();
    if (!watchlist || !activeId || !sortSnapshot) return;

    try {
      await watchlist.updateList(activeId, [...sortSnapshot]);
      setSymbols([...sortSnapshot]);
      sort = null;
      sortSnapshot = null;
    } catch (error) {
      console.warn("[atlas:watchlist] Could not restore the watchlist order", error);
    }
  }

  function openAddSymbol(): void {
    addOpen = true;
    overflowOpen = false;
    createListOpen = false;
    createComboOpen = false;
  }

  function toggleOverflow(): void {
    const opening = !overflowOpen;
    overflowOpen = opening;
    if (opening) menuOpen = false;
  }

  function closeOverflow(restoreFocus = false): void {
    overflowOpen = false;
    if (restoreFocus) {
      root.querySelector<HTMLButtonElement>(".atlas-watchlist__overflow-button")?.focus();
    }
  }

  function openCreateList(symbol?: string): void {
    createListSymbol = symbol ?? null;
    overflowOpen = false;
    menuOpen = false;
    addOpen = false;
    createComboOpen = false;
    createListOpen = true;
  }

  function openCreateCombo(): void {
    overflowOpen = false;
    menuOpen = false;
    addOpen = false;
    createListOpen = false;
    createComboOpen = true;
  }

  function openAddSection(): void {
    if (activeSummary?.kind !== "host") return;
    sectionAfterSymbol = null;
    overflowOpen = false;
    addSectionOpen = true;
  }

  async function createList(title: string): Promise<void> {
    const watchlist = api();
    if (!watchlist) throw new Error("Watchlist API is not available.");

    const created = createListSymbol
      ? await watchlist.createList(title, [createListSymbol])
      : await watchlist.createList(title);
    if (!created) throw new Error("Could not create the watchlist.");

    createListSymbol = null;
    await watchlist.setActiveList(created.id);
    await loadPage(created.id);
  }

  async function createCombo(title: string, memberListIds: string[]): Promise<void> {
    const watchlist = api();
    if (!watchlist) throw new Error("Watchlist API is not available.");

    const created = await watchlist.createCombo(title, memberListIds);
    await watchlist.setActiveList(created.id);
    await loadPage(created.id);
  }

  function openRenameList(): void {
    if (activeSummary?.kind !== "host") return;
    overflowOpen = false;
    renameListOpen = true;
  }

  function openEditCombo(): void {
    if (activeSummary?.kind !== "combo") return;
    overflowOpen = false;
    editComboOpen = true;
  }

  function openDeleteList(): void {
    if (!activeSummary || !activeId) return;
    overflowOpen = false;
    deleteTarget = {
      id: activeId,
      title: activeSummary.title,
      kind: activeSummary.kind,
    };
  }

  async function renameActiveList(title: string): Promise<void> {
    const watchlist = api();
    if (!watchlist || !activeId) throw new Error("Watchlist API is not available.");
    if (activeSummary?.kind !== "host") throw new Error("Only host lists can be renamed.");

    await watchlist.renameList(activeId, title);
    await loadPage(activeId);
  }

  async function updateActiveCombo(title: string, memberListIds: string[]): Promise<void> {
    const watchlist = api();
    if (!watchlist || !activeId) throw new Error("Watchlist API is not available.");
    if (activeSummary?.kind !== "combo") throw new Error("Only combos can be edited.");

    await watchlist.updateCombo(activeId, { title, memberListIds });
    await loadPage(activeId);
  }

  async function deleteActiveList(): Promise<void> {
    const watchlist = api();
    const target = deleteTarget;
    if (!watchlist || !target) throw new Error("Watchlist API is not available.");

    if (target.kind === "combo") {
      await watchlist.deleteCombo(target.id);
      deleteTarget = null;
      await loadPage();
      return;
    }

    // The host leaves a deleted active list selected. Switch first so the page
    // still has a valid active list after deletion.
    const fallback = Object.values(lists).find(
      (list) => list.kind === "host" && list.id !== target.id,
    );
    if (!fallback) throw new Error("Add another watchlist before deleting this one.");

    await watchlist.setActiveList(fallback.id);
    await watchlist.deleteList(target.id);
    deleteTarget = null;
    await loadPage(fallback.id);
  }

  function syncActiveListSymbols(): void {
    if (!activeId) return;

    const summary = lists[activeId];
    if (!summary) return;

    lists = {
      ...lists,
      [activeId]: { ...summary, symbols: [...symbols] },
    };
  }

  function setSymbols(next: string[]): void {
    // Invalidate list reads already in flight. Host list events can arrive
    // before the host has applied a sort or delete, so a stale read must not
    // overwrite newer local state.
    symbolsRequest += 1;
    symbols = next;
    if (activeId && lists[activeId]?.kind === "host") syncActiveListSymbols();
  }

  function applyHostSymbols(next: string[]): void {
    // Reuse the casing already displayed for symbols the host re-reports.
    // Dhan can return the same symbol with different casing after a write;
    // using that string directly changes row keys and reloads every logo.
    const known = new Map(symbols.map((symbol) => [symbol.trim().toLowerCase(), symbol]));
    const reconciled = next.map((symbol) => known.get(symbol.trim().toLowerCase()) ?? symbol);
    if (
      reconciled.length === symbols.length &&
      reconciled.every((symbol, index) => symbol === symbols[index])
    ) {
      return;
    }
    setSymbols(reconciled);
  }

  function refreshActiveSymbols(): void {
    const watchlist = api();
    const id = activeId;
    if (!watchlist || !id) return;

    const request = ++symbolsRequest;
    void watchlist
      .getList(id)
      .then((next) => {
        if (request !== symbolsRequest || id !== activeId || next === null) return;

        // A combo is a live union of its member lists, so only host lists keep
        // a mutable symbols snapshot in the list map.
        applyHostSymbols(next);
      })
      .catch((error) => {
        console.warn("[atlas:watchlist] Could not refresh the active list", error);
      });
  }

  const listSummaryRequests = new SvelteMap<string, number>();

  function refreshListSummary(id: string): void {
    const watchlist = api();
    const summary = lists[id];
    if (!watchlist || !summary || summary.kind !== "host") return;

    const request = (listSummaryRequests.get(id) ?? 0) + 1;
    listSummaryRequests.set(id, request);
    void watchlist
      .getList(id)
      .then((next) => {
        if (listSummaryRequests.get(id) !== request || next === null) return;

        const current = lists[id];
        if (!current) return;
        lists = { ...lists, [id]: { ...current, symbols: next } };
      })
      .catch((error) => {
        console.warn("[atlas:watchlist] Could not refresh the list summary", error);
      });
  }

  function addSymbolToPage(symbol: string): void {
    const normalized = symbol.trim().toLowerCase();
    setSymbols(
      symbols.some((item) => item.trim().toLowerCase() === normalized)
        ? symbols
        : [...symbols, symbol],
    );
  }

  function removeSymbolFromPage(symbol: string): void {
    const normalized = symbol.trim().toLowerCase();
    setSymbols(symbols.filter((item) => item.trim().toLowerCase() !== normalized));
  }

  function nextVisibleSymbol(symbol: string): string | null {
    const visible: string[] = [];
    for (const row of rows) {
      if (row.kind === "symbol" && !row.hidden) visible.push(row.symbol);
    }

    const normalized = symbol.trim().toLowerCase();
    const index = visible.findIndex((item) => item.trim().toLowerCase() === normalized);
    if (index < 0) return null;

    // Prefer the row below. If the deleted row was last, keep the user in the
    // table by selecting the row above it instead.
    return visible[index + 1] ?? visible[index - 1] ?? null;
  }

  async function addSymbolToList(listId: string, symbol: string): Promise<void> {
    const watchlist = api();
    if (!watchlist) throw new Error("Watchlist API is not available.");

    try {
      await watchlist.addSymbolToList(listId, symbol);

      const target = lists[listId];
      const nextSymbols = await watchlist.getList(listId);
      if (target && nextSymbols) {
        lists = {
          ...lists,
          [listId]: { ...target, symbols: nextSymbols },
        };
      }

      if (activeId) {
        const nextActive = await watchlist.getList(activeId);
        if (nextActive) applyHostSymbols(nextActive);
      }
    } catch (error) {
      console.warn("[atlas:watchlist] Could not add symbol to list", error);
      throw error;
    }
  }

  async function removeSymbolFromList(listId: string, symbol: string): Promise<void> {
    const watchlist = api();
    if (!watchlist) throw new Error("Watchlist API is not available.");

    try {
      await watchlist.removeSymbolFromList(listId, symbol);

      const target = lists[listId];
      const nextSymbols = await watchlist.getList(listId);
      if (target && nextSymbols) {
        lists = {
          ...lists,
          [listId]: { ...target, symbols: nextSymbols },
        };
      }

      if (listId === activeId && nextSymbols) applyHostSymbols(nextSymbols);
    } catch (error) {
      console.warn("[atlas:watchlist] Could not remove symbol from list", error);
      throw error;
    }
  }

  function openContextMenu(event: MouseEvent, symbol: string): void {
    event.preventDefault();
    event.stopPropagation();
    if (!canDeleteSymbols) return;

    contextMenu = {
      symbol,
      x: event.clientX,
      y: event.clientY,
    };
  }

  function addSectionFromContext(): void {
    if (!contextMenu) return;
    sectionAfterSymbol = contextMenu.symbol;
    addSectionOpen = true;
  }

  async function createSection(title: string): Promise<void> {
    const watchlist = api();
    if (!watchlist) throw new Error("Watchlist API is not available.");
    if (!activeId) throw new Error("No active watchlist.");

    const current = await watchlist.getList(activeId);
    if (!current) throw new Error("Could not read the active watchlist.");

    const name = title.trim().replace(/^#+\s*/, "") || "New section";
    const marker = `###${name}`;

    let next: string[];
    if (sectionAfterSymbol) {
      const symbolIndex = current.indexOf(sectionAfterSymbol);
      if (symbolIndex < 0) throw new Error("The selected symbol is no longer in this list.");

      next = [...current.slice(0, symbolIndex + 1), marker, ...current.slice(symbolIndex + 1)];
    } else {
      next = [...current, marker];
    }

    await watchlist.updateList(activeId, next);
    setSymbols(next);
    sectionAfterSymbol = null;
  }

  function addContextSymbolToList(listId: string): Promise<void> {
    if (!contextMenu) return Promise.resolve();
    return addSymbolToList(listId, contextMenu.symbol);
  }

  function removeContextSymbolFromList(listId: string): Promise<void> {
    if (!contextMenu) return Promise.resolve();
    return removeSymbolFromList(listId, contextMenu.symbol);
  }

  function focusContextSymbol(): void {
    if (contextMenu) void selectSymbol(contextMenu.symbol);
  }

  function createListFromContext(): void {
    if (contextMenu) openCreateList(contextMenu.symbol);
  }

  function deleteContextSymbol(): void {
    if (contextMenu) void deleteSymbol(contextMenu.symbol);
  }

  async function deleteSymbol(symbol: string): Promise<void> {
    const watchlist = api();
    const listId = activeId;
    if (!watchlist || !listId) return;
    if (lists[listId]?.kind === "combo") return;

    const normalized = symbol.trim().toLowerCase();
    const selectedRow = [...root.querySelectorAll<HTMLButtonElement>(".atlas-watchlist__row")].find(
      (row) => row.dataset.symbol?.trim().toLowerCase() === normalized,
    );
    const wasSelected =
      selectedRow?.classList.contains("is-selected") === true ||
      (!!selectedRowSymbol && selectedRowSymbol.trim().toLowerCase() === normalized) ||
      (!!activeSymbol && activeSymbol.trim().toLowerCase() === normalized);
    const nextSymbol = wasSelected ? nextVisibleSymbol(symbol) : null;

    try {
      const removed = await watchlist.removeSymbolFromList(listId, symbol);
      if (removed) {
        if (wasSelected) selectedRowSymbol = null;
        removeSymbolFromPage(symbol);
        if (nextSymbol) void selectSymbol(nextSymbol);
        return;
      }

      // The host may already have dropped the symbol while the page still shows
      // a stale row. Re-read the displayed list so the delete is not a silent no-op.
      console.warn("[atlas:watchlist] Host did not remove symbol; reconciling list", symbol);
      const next = await watchlist.getList(listId);
      if (next) {
        applyHostSymbols(next);
        const stillPresent = next.some((item) => item.trim().toLowerCase() === normalized);
        if (!stillPresent && nextSymbol) {
          if (wasSelected) selectedRowSymbol = null;
          void selectSymbol(nextSymbol);
        }
      }
    } catch (error) {
      console.warn("[atlas:watchlist] Could not delete symbol", error);
    }
  }

  async function focusSymbol(symbol: string): Promise<void> {
    const watchlist = api();
    if (!watchlist) throw new Error("Watchlist API is not available.");

    const listId = await watchlist.getActiveListId();
    if (!listId) throw new Error("No active watchlist.");

    if (!symbols.some((item) => item.trim().toLowerCase() === symbol.trim().toLowerCase())) {
      const added = await watchlist.addSymbolToList(listId, symbol);
      if (added) addSymbolToPage(symbol);
    }

    addOpen = false;
    collapsedByList.delete(listId);
    await tick();

    const row = [...root.querySelectorAll<HTMLButtonElement>(".atlas-watchlist__row")].find(
      (item) => item.dataset.symbol === symbol,
    );
    row?.scrollIntoView({ block: "center" });
    row?.focus();
  }

  async function loadFavorites(): Promise<void> {
    const watchlist = api();
    if (!watchlist) return;

    try {
      favorites = await watchlist.getFavorites();
    } catch (error) {
      console.warn("[atlas:watchlist] Could not load favorites", error);
    }
  }

  async function toggleFavorite(id: string): Promise<void> {
    const watchlist = api();
    if (!watchlist) return;

    const next = favorites.includes(id)
      ? favorites.filter((favoriteId) => favoriteId !== id)
      : [...favorites, id];

    try {
      await watchlist.setFavorites(next);
      favorites = next;
    } catch (reason) {
      error = reason instanceof Error ? reason.message : "Could not update favorites.";
    }
  }

  function toggleMenu(): void {
    if (!Object.keys(lists).length) return;
    const opening = !menuOpen;
    menuOpen = opening;
    if (opening) {
      overflowOpen = false;
      void loadPage();
    }
  }

  function closeMenu(restoreFocus = false): void {
    menuOpen = false;
    if (restoreFocus) {
      root.querySelector<HTMLButtonElement>(".atlas-watchlist__switcher-button")?.focus();
    }
  }

  async function switchList(id: string): Promise<void> {
    const watchlist = api();
    if (!watchlist) return;

    if (id === activeId) {
      menuOpen = false;
      return;
    }

    menuOpen = false;
    overflowOpen = false;

    try {
      await watchlist.setActiveList(id);
      await loadPage(id);
    } catch (reason) {
      loading = false;
      error = reason instanceof Error ? reason.message : "Could not switch watchlists.";
    }
  }

  async function selectSymbol(symbol: string): Promise<void> {
    // Move the selected-row border immediately rather than waiting for the
    // chart to switch symbols and echo the new active symbol back.
    activeSymbol = symbol;
    selectedRowSymbol = symbol;
    const chart = window.__atlas_tv?.activeChart?.();
    if (!chart?.setSymbol) return;

    pendingSymbol = symbol;
    try {
      await chart.setSymbol(symbol);
    } catch (error) {
      console.warn("[atlas:watchlist] Could not set the chart symbol", error);
    } finally {
      if (pendingSymbol === symbol) pendingSymbol = null;
    }
  }

  onMount(() => {
    const document = root.ownerDocument;
    let topDocument: Document | null = null;
    try {
      topDocument = window.top?.document ?? null;
    } catch {
      // A cross-origin host page cannot be observed; keep the page listener.
    }
    const switcher = root.querySelector<HTMLElement>(".atlas-watchlist__switcher");

    const overflow = root.querySelector<HTMLElement>(".atlas-watchlist__overflow");

    const onPointerDown = (event: PointerEvent): void => {
      const target = event.target as Node | null;
      if (menuOpen && !switcher?.contains(target)) closeMenu();
      if (overflowOpen && !overflow?.contains(target)) closeOverflow();
    };

    const onKeydown = (event: KeyboardEvent): void => {
      if (event.key === "Delete" || event.key === "Backspace") {
        if (event.defaultPrevented || event.repeat || !canDeleteSymbols || !selectedRowSymbol)
          return;
        if (
          menuOpen ||
          overflowOpen ||
          addOpen ||
          contextMenu ||
          createListOpen ||
          createComboOpen ||
          renameListOpen ||
          editComboOpen ||
          deleteTarget ||
          addSectionOpen ||
          document.querySelector("dialog[open]") ||
          topDocument?.querySelector("dialog[open]")
        ) {
          return;
        }

        // The chart moves focus to the host page body, so Delete can arrive
        // outside this iframe. Check the tag instead of using instanceof, which
        // would fail for an element from the top document's realm.
        const target = event.target as HTMLElement | null;
        if (
          target?.tagName === "INPUT" ||
          target?.tagName === "TEXTAREA" ||
          target?.tagName === "SELECT" ||
          target?.isContentEditable
        ) {
          return;
        }

        event.preventDefault();
        event.stopPropagation();
        void deleteSymbol(selectedRowSymbol);
        return;
      }

      if (event.key !== "Escape") return;
      if (menuOpen) closeMenu(true);
      else if (overflowOpen) closeOverflow(true);
    };

    // The chart's canvas lives in the top document on tv.dhan.co. Listening
    // there (in capture phase) keeps Delete working when the chart owns focus.
    const keyListeners: Array<{ document: Document; capture: boolean }> = [
      { document, capture: false },
    ];
    if (topDocument && topDocument !== document) {
      keyListeners.push({ document: topDocument, capture: true });
    }

    for (const listener of keyListeners) {
      listener.document.addEventListener("pointerdown", onPointerDown, listener.capture);
      listener.document.addEventListener("keydown", onKeydown, listener.capture);
    }

    try {
      const chart = window.__atlas_tv?.activeChart?.();
      if (chart?.onSymbolChanged) {
        const subscription = chart.onSymbolChanged();
        if (subscription?.subscribe) {
          const onSymbolChanged = () => {
            const next = readChartSymbol();
            if (pendingSymbol) {
              if (next?.trim() === pendingSymbol.trim()) {
                activeSymbol = next;
                pendingSymbol = null;
              }
              return;
            }
            activeSymbol = next;
          };
          subscription.subscribe(null, onSymbolChanged);
          chartCleanup = () => {
            try {
              subscription.unsubscribe?.(null, onSymbolChanged);
            } catch (error) {
              console.warn("[atlas:watchlist] Could not unsubscribe from chart symbols", error);
            }
          };
        }
      }
    } catch (error) {
      console.warn("[atlas:watchlist] Could not subscribe to chart symbols", error);
    }

    const watchlist = api();
    const subscriptions = new SubscriptionBag();
    subscriptions.add(
      window.atlasEarnings?.subscribe((next) => {
        earningsEvents = next.events;
      }),
    );
    subscriptions.add(
      watchlist?.onListChanged((id) => {
        const currentId = activeId;
        const current = currentId ? lists[currentId] : undefined;
        const isActiveHostList = !!currentId && id === currentId;
        const isActiveComboMember =
          current?.kind === "combo" && (current.memberListIds ?? []).includes(id);
        if (isActiveHostList || isActiveComboMember) refreshActiveSymbols();
        if (!isActiveHostList) refreshListSummary(id);
      }),
    );
    subscriptions.add(watchlist?.onListAdded(() => void refreshLists()));
    subscriptions.add(
      watchlist?.onListRemoved((id) => {
        const currentId = activeId;
        const current = currentId ? lists[currentId] : undefined;
        const isActiveHostList = !!currentId && id === currentId;
        const isActiveComboMember =
          current?.kind === "combo" && (current.memberListIds ?? []).includes(id);
        if (lists[id]) {
          const next = { ...lists };
          delete next[id];
          lists = next;
        }
        if (isActiveHostList) void refreshActiveList();
        else if (isActiveComboMember) refreshActiveSymbols();
      }),
    );
    subscriptions.add(
      watchlist?.onListRenamed((id, _oldTitle, newTitle) => {
        const current = lists[id];
        if (!current) return;
        const next = { ...current, title: newTitle };
        const color = colorForTitle(newTitle);
        if (color) next.color = color;
        else delete next.color;
        lists = { ...lists, [id]: next };
      }),
    );
    subscriptions.add(watchlist?.onActiveListChanged(() => void refreshActiveList()));
    subscriptions.add(
      watchlist?.onCombosChanged((combos) => {
        const next = { ...lists };
        for (const [id, list] of Object.entries(next)) {
          if (list.kind === "combo") delete next[id];
        }
        for (const combo of Object.values(combos)) {
          next[combo.id] = {
            id: combo.id,
            title: combo.title,
            kind: "combo",
            memberListIds: [...combo.memberListIds],
          };
        }
        lists = next;
        if (activeId && combos[activeId]) refreshActiveSymbols();
        else if (activeId && !lists[activeId]) void refreshActiveList();
      }),
    );
    subscriptions.add(
      watchlist?.onFavoritesChanged((ids) => {
        favorites = ids;
      }),
    );
    subscriptions.add(
      watchlist?.onSettingsChanged((next) => {
        settings = next;
      }),
    );

    void loadPage();
    void loadFavorites();
    void loadSettings();

    return () => {
      for (const listener of keyListeners) {
        listener.document.removeEventListener("pointerdown", onPointerDown, listener.capture);
        listener.document.removeEventListener("keydown", onKeydown, listener.capture);
      }
      subscriptions.clear();
      chartCleanup?.();
    };
  });
</script>

<div class="atlas-page atlas-watchlist" bind:this={root}>
  <WatchlistHeader
    title={titleFor(activeId)}
    {lists}
    {activeId}
    {favorites}
    {menuOpen}
    {overflowOpen}
    columns={settings.columns}
    disabled={Object.keys(lists).length === 0}
    {addSymbolDisabled}
    onToggle={toggleMenu}
    onToggleOverflow={toggleOverflow}
    onToggleColumn={toggleColumn}
    onSelect={switchList}
    onToggleFavorite={toggleFavorite}
    onAddSymbol={openAddSymbol}
    onAddList={() => openCreateList()}
    onAddCombo={openCreateCombo}
    onAddSection={openAddSection}
    onRenameList={openRenameList}
    onDeleteList={openDeleteList}
    onEditCombo={openEditCombo}
    onDeleteCombo={openDeleteList}
    onClose={closeMenu}
  />

  {#if createListOpen}
    <WatchlistCreateList onSave={createList} onClose={() => (createListOpen = false)} />
  {/if}

  {#if createComboOpen}
    <WatchlistCreateCombo {lists} onSave={createCombo} onClose={() => (createComboOpen = false)} />
  {/if}

  {#if renameListOpen && activeSummary?.kind === "host"}
    <WatchlistCreateList
      initialTitle={activeSummary.title}
      heading="Rename list"
      onSave={renameActiveList}
      onClose={() => (renameListOpen = false)}
    />
  {/if}

  {#if editComboOpen && activeSummary?.kind === "combo"}
    <WatchlistCreateCombo
      {lists}
      initialTitle={activeSummary.title}
      initialMemberListIds={activeSummary.memberListIds ?? []}
      heading="Edit combo list"
      onSave={updateActiveCombo}
      onClose={() => (editComboOpen = false)}
    />
  {/if}

  {#if deleteTarget}
    <WatchlistConfirm
      heading={deleteTarget.kind === "combo" ? "Delete combo" : "Delete list"}
      message={`Delete "${deleteTarget.title}"? This cannot be undone.`}
      onConfirm={deleteActiveList}
      onClose={() => (deleteTarget = null)}
    />
  {/if}

  {#if addSectionOpen}
    <WatchlistAddSection
      onSave={createSection}
      onClose={() => {
        addSectionOpen = false;
        sectionAfterSymbol = null;
      }}
    />
  {/if}

  {#if addOpen}
    <WatchlistAddSymbol
      listId={activeId}
      colors={symbolColors}
      existingSymbols={symbols}
      onAdded={addSymbolToPage}
      onRemoved={removeSymbolFromPage}
      onFocus={focusSymbol}
      onClose={() => (addOpen = false)}
    />
  {/if}

  {#if contextMenu}
    <WatchlistContextMenu
      symbol={contextMenu.symbol}
      x={contextMenu.x}
      y={contextMenu.y}
      {lists}
      {activeId}
      onAddToList={addContextSymbolToList}
      onRemoveFromList={removeContextSymbolFromList}
      onFocus={focusContextSymbol}
      onAddSymbol={openAddSymbol}
      onCreateList={createListFromContext}
      onAddSection={addSectionFromContext}
      onDelete={deleteContextSymbol}
      onClose={() => (contextMenu = null)}
    />
  {/if}

  <WatchlistFavorites {lists} {favorites} {activeId} onSelect={switchList} />

  <div class="atlas-watchlist__body">
    <WatchlistTable
      {status}
      {error}
      {rows}
      {activeSymbol}
      colors={symbolColors}
      {halalStatuses}
      {earningsDates}
      columns={settings.columns}
      columnWidths={settings.columnWidths}
      {canDeleteSymbols}
      onDeleteSymbol={deleteSymbol}
      onSelectSymbol={selectSymbol}
      onContextMenu={openContextMenu}
      onColumnWidthsChange={resizeColumns}
      {sort}
      {canSort}
      canRestore={!!sortSnapshot}
      canAddSymbol={!addSymbolDisabled}
      onSort={cycleSort}
      onRestoreSort={restoreSortOrder}
      onAddSymbol={openAddSymbol}
      onDeleteSection={deleteSection}
      onToggleSection={toggleSection}
    />
  </div>

  {#if activeId}
    <footer class="atlas-watchlist__footer">
      <span>
        {loading
          ? "Loading…"
          : `${symbolCount.toLocaleString("en-IN")} ${symbolCount === 1 ? "symbol" : "symbols"}`}
      </span>
    </footer>
  {/if}
</div>
