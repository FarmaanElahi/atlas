<script lang="ts">
  import { onDestroy, onMount, tick } from "svelte";
  import { SvelteMap, SvelteSet } from "svelte/reactivity";
  import {
    DEFAULT_WATCHLIST_SETTINGS,
    type WatchList,
    type WatchlistColumnKey,
    type WatchlistColumnWidths,
    type WatchlistSettings,
  } from "@atlas/core/lib/watchlist/watchlist";
  import WatchlistAddSection from "./WatchlistAddSection.svelte";
  import WatchlistAddSymbol from "./WatchlistAddSymbol.svelte";
  import WatchlistContextMenu from "./WatchlistContextMenu.svelte";
  import WatchlistCreateCombo from "./WatchlistCreateCombo.svelte";
  import WatchlistCreateList from "./WatchlistCreateList.svelte";
  import WatchlistFavorites from "./WatchlistFavorites.svelte";
  import WatchlistHeader from "./WatchlistHeader.svelte";
  import WatchlistSettingsPanel from "./WatchlistSettings.svelte";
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
  let addSectionOpen = $state(false);
  let sectionAfterSymbol: string | null = null;
  let activeSymbol = $state<string | null>(null);
  let favorites = $state<string[]>([]);
  let settings = $state<WatchlistSettings>(DEFAULT_WATCHLIST_SETTINGS);
  let addOpen = $state(false);
  let settingsOpen = $state(false);
  let contextMenu = $state<{ symbol: string; x: number; y: number } | null>(null);
  let sort = $state<WatchlistSortState | null>(null);
  let sortSnapshot = $state<string[] | null>(null);
  let sortedListId: string | null = null;

  const collapsedByList = new SvelteMap<string, SvelteSet<string>>();
  const emptyCollapsed = new SvelteSet<string>();
  let generation = 0;
  let chartCleanup: (() => void) | null = null;
  let columnSaveTimer: ReturnType<typeof setTimeout> | undefined;
  let pendingColumnWidths: WatchlistColumnWidths | null = null;

  const COLUMN_WIDTH_SAVE_DELAY = 400;

  let rows = $derived(buildRows(symbols, collapsedFor(activeId)));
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
        const key = `${sectionIndex}:${title}`;
        sectionIndex += 1;
        hidden = collapsed.has(key);
        next.push({ kind: "section", key, title, collapsed: hidden });
        continue;
      }

      const occurrence = occurrences[item] ?? 0;
      occurrences[item] = occurrence + 1;
      next.push({ kind: "symbol", key: `${occurrence}:${item}`, symbol: item, hidden });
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
      if (gen !== generation) return;

      if (expectedId && nextActiveId !== expectedId) {
        loading = false;
        error = "The host did not switch watchlists.";
        return;
      }

      error = "";
      lists = nextLists;
      activeId = nextActiveId;
      symbols = nextSymbols ?? [];
      activeSymbol = readChartSymbol();
      loading = false;
    } catch (reason) {
      if (gen !== generation) return;
      loading = false;
      error = reason instanceof Error ? reason.message : "Could not load the watchlist.";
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

  function takePendingColumnWidths(): WatchlistColumnWidths | null {
    if (columnSaveTimer) clearTimeout(columnSaveTimer);
    columnSaveTimer = undefined;
    const pending = pendingColumnWidths;
    pendingColumnWidths = null;
    return pending;
  }

  async function persistSettings(patch: Partial<WatchlistSettings>): Promise<void> {
    const watchlist = api();
    if (!watchlist) return;

    try {
      settings = await watchlist.updateSettings(patch);
      error = "";
    } catch (reason) {
      error = reason instanceof Error ? reason.message : "Could not update settings.";
    }
  }

  async function updateSettings(patch: Partial<WatchlistSettings>): Promise<void> {
    // Preserve the latest resize in the same write as another settings change.
    const pending = takePendingColumnWidths();
    const next = pending ? { ...patch, columnWidths: pending } : patch;
    await persistSettings(next);
  }

  function resizeColumns(columnWidths: WatchlistColumnWidths): void {
    const next = { ...columnWidths };
    settings = { ...settings, columnWidths: next };
    pendingColumnWidths = next;

    if (columnSaveTimer) clearTimeout(columnSaveTimer);
    columnSaveTimer = setTimeout(() => {
      columnSaveTimer = undefined;
      const pending = pendingColumnWidths;
      pendingColumnWidths = null;
      if (pending) void persistSettings({ columnWidths: pending });
    }, COLUMN_WIDTH_SAVE_DELAY);
  }

  function toggleColumn(column: WatchlistColumnKey): void {
    const columns = { ...settings.columns, [column]: !settings.columns[column] };
    settings = { ...settings, columns };

    if (sort?.key === column) sort = null;

    void updateSettings({ columns });
  }

  function captureSortValues(key: WatchlistSortKey): WatchlistSortValues {
    const values: WatchlistSortValues = {};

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

    const direction = sort?.key === key && sort.direction === "asc" ? "desc" : "asc";
    const snapshot = sortSnapshot ?? [...symbols];
    const next = sortWatchlistSymbols(symbols, { key, direction }, captureSortValues(key));

    try {
      // Sorting is applied to the host list itself. The members are unchanged;
      // only their order is written back and persists across reloads.
      await watchlist.updateList(activeId, next);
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
      sort = null;
      sortSnapshot = null;
    } catch (error) {
      console.warn("[atlas:watchlist] Could not restore the watchlist order", error);
    }
  }

  function openAddSymbol(): void {
    addOpen = true;
    settingsOpen = false;
    overflowOpen = false;
    createListOpen = false;
    createComboOpen = false;
  }

  function openSettings(): void {
    settingsOpen = true;
    addOpen = false;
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
    settingsOpen = false;
    createComboOpen = false;
    createListOpen = true;
  }

  function openCreateCombo(): void {
    overflowOpen = false;
    menuOpen = false;
    addOpen = false;
    settingsOpen = false;
    createListOpen = false;
    createComboOpen = true;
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

  function syncActiveListSymbols(): void {
    if (!activeId) return;

    const summary = lists[activeId];
    if (!summary) return;

    lists = {
      ...lists,
      [activeId]: { ...summary, symbols: [...symbols] },
    };
  }

  function addSymbolToPage(symbol: string): void {
    if (!symbols.includes(symbol)) symbols = [...symbols, symbol];
    syncActiveListSymbols();
  }

  function removeSymbolFromPage(symbol: string): void {
    symbols = symbols.filter((item) => item !== symbol);
    syncActiveListSymbols();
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
        symbols = nextActive ?? [];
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

      if (listId === activeId) symbols = nextSymbols ?? [];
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
    if (!sectionAfterSymbol) throw new Error("No symbol selected for the section.");

    const current = await watchlist.getList(activeId);
    if (!current) throw new Error("Could not read the active watchlist.");

    const symbolIndex = current.indexOf(sectionAfterSymbol);
    if (symbolIndex < 0) throw new Error("The selected symbol is no longer in this list.");

    const name = title.trim().replace(/^#+\s*/, "") || "New section";
    const next = [
      ...current.slice(0, symbolIndex + 1),
      `###${name}`,
      ...current.slice(symbolIndex + 1),
    ];

    await watchlist.updateList(activeId, next);
    symbols = next;
    syncActiveListSymbols();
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
    if (!watchlist) return;

    try {
      const removed = await watchlist.removeSymbol(symbol);
      if (removed) {
        removeSymbolFromPage(symbol);
        return;
      }

      // The host may already have dropped the symbol while the page still shows
      // a stale row. Re-read the active list so the delete is not a silent no-op.
      if (activeId) {
        console.warn("[atlas:watchlist] Host did not remove symbol; reconciling list", symbol);
        symbols = (await watchlist.getList(activeId)) ?? [];
        syncActiveListSymbols();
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

    if (!symbols.includes(symbol)) {
      await watchlist.addSymbol(symbol);
      addSymbolToPage(symbol);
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
    try {
      const chart = window.__atlas_tv?.activeChart?.();
      if (!chart?.setSymbol) return;
      await chart.setSymbol(symbol);
      activeSymbol = symbol;
    } catch (error) {
      console.warn("[atlas:watchlist] Could not set the chart symbol", error);
    }
  }

  onMount(() => {
    const document = root.ownerDocument;
    const switcher = root.querySelector<HTMLElement>(".atlas-watchlist__switcher");

    const overflow = root.querySelector<HTMLElement>(".atlas-watchlist__overflow");

    const onPointerDown = (event: PointerEvent): void => {
      const target = event.target as Node | null;
      if (menuOpen && !switcher?.contains(target)) closeMenu();
      if (overflowOpen && !overflow?.contains(target)) closeOverflow();
    };

    const onKeydown = (event: KeyboardEvent): void => {
      if (event.key !== "Escape") return;
      if (menuOpen) closeMenu(true);
      else if (overflowOpen) closeOverflow(true);
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeydown);

    try {
      const chart = window.__atlas_tv?.activeChart?.();
      if (chart?.onSymbolChanged) {
        const subscription = chart.onSymbolChanged();
        if (subscription?.subscribe) {
          const onSymbolChanged = () => {
            activeSymbol = readChartSymbol();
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
    const listCleanup = watchlist?.onListChanged((id) => {
      if (id !== activeId) return;

      void watchlist
        .getList(id)
        .then((next) => {
          if (id !== activeId || !next) return;
          symbols = next;
          syncActiveListSymbols();
        })
        .catch((error) => {
          console.warn("[atlas:watchlist] Could not refresh changed list", error);
        });
    });
    const favoritesCleanup = watchlist?.onFavoritesChanged((ids) => {
      favorites = ids;
    });
    const settingsCleanup = watchlist?.onSettingsChanged((next) => {
      settings = next;
    });

    void loadPage();
    void loadFavorites();
    void loadSettings();

    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeydown);
      listCleanup?.();
      favoritesCleanup?.();
      settingsCleanup?.();
      chartCleanup?.();
    };
  });

  onDestroy(() => {
    const pending = takePendingColumnWidths();
    const watchlist = api();
    if (!pending || !watchlist) return;

    void watchlist.updateSettings({ columnWidths: pending }).catch((error) => {
      console.warn("[atlas:watchlist] Could not flush column widths", error);
    });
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
    onOpenSettings={openSettings}
    onClose={closeMenu}
  />

  {#if createListOpen}
    <WatchlistCreateList onSave={createList} onClose={() => (createListOpen = false)} />
  {/if}

  {#if createComboOpen}
    <WatchlistCreateCombo {lists} onSave={createCombo} onClose={() => (createComboOpen = false)} />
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
      existingSymbols={symbols}
      onAdded={addSymbolToPage}
      onRemoved={removeSymbolFromPage}
      onFocus={focusSymbol}
      onClose={() => (addOpen = false)}
    />
  {/if}

  {#if settingsOpen}
    <WatchlistSettingsPanel
      {settings}
      onChange={(patch) => void updateSettings(patch)}
      onClose={() => (settingsOpen = false)}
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
      showLogos={settings.showLogos}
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
      onSort={cycleSort}
      onRestoreSort={restoreSortOrder}
      onToggleSection={toggleSection}
    />
  </div>
</div>
