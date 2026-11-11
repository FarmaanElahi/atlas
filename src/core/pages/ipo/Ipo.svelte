<script lang="ts">
  import { onMount } from "svelte";
  import { IPO_COLUMNS, type IpoColumnKey } from "@atlas/core/lib/ipo/columns";
  import type { IpoRange } from "@atlas/core/lib/ipo/protocol";
  import { IPO_RANGES } from "@atlas/core/lib/ipo/protocol";
  import type { IpoRow as IpoRowData, IpoState } from "@atlas/core/lib/ipo/types";
  import type { PlatformSymbol } from "@atlas/core/lib/earnings/types";
  import type { ListSummary } from "@atlas/core/lib/watchlist/watchlist";
  import WatchlistAddSection from "../watchlist/WatchlistAddSection.svelte";
  import WatchlistAddSymbol from "../watchlist/WatchlistAddSymbol.svelte";
  import WatchlistContextMenu from "../watchlist/WatchlistContextMenu.svelte";
  import WatchlistCreateList from "../watchlist/WatchlistCreateList.svelte";
  import IpoTable from "./IpoTable.svelte";
  import { sortIpoRows, type IpoSortKey, type IpoSortState } from "./sort";

  const rangeLabels: Record<IpoRange, string> = {
    3: "3D",
    7: "7D",
    15: "15D",
    30: "1M",
    90: "3M",
    180: "6M",
    365: "1Y",
  };

  let viewState = $state<IpoState>({
    status: "idle",
    range: 7,
    hiddenColumns: [],
    columnWidths: {},
    rows: [],
    fetchedAt: null,
    error: null,
  });
  let toast = $state<string | null>(null);
  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  let header = $state<HTMLElement>();
  let columnsOpen = $state(false);
  let sort = $state<IpoSortState | null>(null);
  let selectedKey = $state<string | null>(null);
  let lists = $state<Record<string, ListSummary>>({});
  let activeListId = $state<string | null>(null);
  let contextMenu = $state<{ symbol: string; x: number; y: number } | null>(null);
  let createListOpen = $state(false);
  let createListSymbol: string | null = null;
  let addSymbolOpen = $state(false);
  let addSectionOpen = $state(false);
  let sectionAfterSymbol: string | null = null;

  let refreshTitle = $derived(viewState.status === "loading" ? "Refreshing IPOs…" : "Refresh IPOs");
  let visibleColumns = $derived(
    IPO_COLUMNS.map((column) => column.key).filter((key) => !viewState.hiddenColumns.includes(key)),
  );
  let rows = $derived(sortIpoRows(viewState.rows, sort));

  onMount(() => {
    const api = window.atlasIpo;
    if (!api) {
      viewState = { ...viewState, status: "error", error: "IPO API is not available." };
      return;
    }

    const unsubscribe = api.subscribe((next) => {
      viewState = next;
    });

    void api.ready.then(() => {
      viewState = api.getState();
      if (viewState.status === "idle") void refresh();
    });
    void refreshWatchlists();

    const document = header?.ownerDocument;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && !header?.contains(target)) columnsOpen = false;
    };
    const onKeydown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && columnsOpen) {
        columnsOpen = false;
        header?.querySelector<HTMLButtonElement>(".atlas-ipo__columns-button")?.focus();
      }
    };
    document?.addEventListener("pointerdown", onPointerDown);
    document?.addEventListener("keydown", onKeydown);

    return () => {
      unsubscribe();
      document?.removeEventListener("pointerdown", onPointerDown);
      document?.removeEventListener("keydown", onKeydown);
      if (toastTimer) clearTimeout(toastTimer);
    };
  });

  async function refreshWatchlists(): Promise<void> {
    const watchlist = window.atlasWatchlist;
    if (!watchlist) return;
    try {
      const [nextLists, nextActive] = await Promise.all([
        watchlist.getAllLists(),
        watchlist.getActiveListId(),
      ]);
      lists = nextLists;
      activeListId = nextActive;
    } catch (error) {
      console.warn("[atlas:ipo] could not load watchlists", error);
    }
  }

  async function openContextMenu(event: MouseEvent, symbol: string): Promise<void> {
    event.preventDefault();
    event.stopPropagation();
    await refreshWatchlists();
    contextMenu = { symbol, x: event.clientX, y: event.clientY };
  }

  async function addContextToList(listId: string): Promise<void> {
    const symbol = contextMenu?.symbol;
    if (!symbol) return;
    await window.atlasWatchlist?.addSymbolToList(listId, symbol);
    await refreshWatchlists();
  }

  async function removeContextFromList(listId: string): Promise<void> {
    const symbol = contextMenu?.symbol;
    if (!symbol) return;
    await window.atlasWatchlist?.removeSymbolFromList(listId, symbol);
    await refreshWatchlists();
  }

  async function focusSymbol(symbol: string): Promise<void> {
    try {
      await window.__atlas_tv?.activeChart?.()?.setSymbol?.(symbol);
    } catch (error) {
      console.warn("[atlas:ipo] could not focus symbol", error);
    }
  }

  async function focusContextSymbol(): Promise<void> {
    const symbol = contextMenu?.symbol;
    if (symbol) await focusSymbol(symbol);
  }

  function createListFromContext(): void {
    if (!contextMenu) return;
    createListSymbol = contextMenu.symbol;
    createListOpen = true;
  }

  function addSymbolFromContext(): void {
    addSymbolOpen = true;
  }

  function addSectionFromContext(): void {
    sectionAfterSymbol = contextMenu?.symbol ?? null;
    addSectionOpen = true;
  }

  async function createSection(title: string): Promise<void> {
    const watchlist = window.atlasWatchlist;
    const listId = activeListId;
    if (!watchlist || !listId) throw new Error("No active watchlist.");

    const current = await watchlist.getList(listId);
    if (!current) throw new Error("Could not read the active watchlist.");
    const marker = `###${title.trim().replace(/^#+\s*/, "") || "New section"}`;
    const index = sectionAfterSymbol ? current.indexOf(sectionAfterSymbol) : -1;
    const next =
      index >= 0
        ? [...current.slice(0, index + 1), marker, ...current.slice(index + 1)]
        : [...current, marker];
    await watchlist.updateList(listId, next);
    await refreshWatchlists();
    addSectionOpen = false;
    sectionAfterSymbol = null;
  }

  async function deleteContextSymbol(): Promise<void> {
    const symbol = contextMenu?.symbol;
    const listId = activeListId;
    if (!symbol || !listId) return;
    await window.atlasWatchlist?.removeSymbolFromList(listId, symbol);
    await refreshWatchlists();
  }

  async function createList(title: string): Promise<void> {
    const watchlist = window.atlasWatchlist;
    if (!watchlist) throw new Error("Watchlist API is not available.");
    await watchlist.createList(title, createListSymbol ? [createListSymbol] : []);
    await refreshWatchlists();
    createListOpen = false;
    createListSymbol = null;
  }

  async function refresh(): Promise<void> {
    const api = window.atlasIpo;
    if (!api) return;
    await api.refresh();
  }

  async function chooseRange(range: IpoRange): Promise<void> {
    const api = window.atlasIpo;
    if (!api) return;
    await api.setRange(range);
    await api.refresh();
  }

  async function toggleColumn(key: IpoColumnKey): Promise<void> {
    const api = window.atlasIpo;
    if (!api) return;
    if (!viewState.hiddenColumns.includes(key) && sort?.key === key) sort = null;
    await api.setColumnVisible(key, viewState.hiddenColumns.includes(key));
  }

  function toggleSort(key: IpoSortKey): void {
    sort =
      sort?.key === key
        ? { key, direction: sort.direction === "asc" ? "desc" : "asc" }
        : { key, direction: "asc" };
  }

  async function saveColumnWidths(widths: Record<string, number>): Promise<void> {
    await window.atlasIpo?.setColumnWidths(widths);
  }

  async function selectRow(row: IpoRowData): Promise<void> {
    const platform: PlatformSymbol = {
      exchange: row.exchange,
      tradingSymbol: row.tradingSymbol,
    };
    const platformSymbols = window.atlasPlatformSymbols;
    if (!platformSymbols) {
      showToast(`Could not open ${row.tradingSymbol} on this chart.`);
      return;
    }

    const resolved = await platformSymbols.resolve(platform);
    if (!resolved) {
      showToast(`Could not resolve ${row.tradingSymbol}.`);
      return;
    }

    try {
      const chart = window.__atlas_tv?.activeChart?.();
      if (!chart?.setSymbol) throw new Error("Chart is not available.");
      await chart.setSymbol(resolved.hostSymbol);
      selectedKey = row.key;
    } catch (error) {
      console.warn("[atlas:ipo] Could not set the chart symbol", error);
      showToast(`Could not open ${row.tradingSymbol} on this chart.`);
    }
  }

  function showToast(message: string): void {
    toast = message;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast = null;
      toastTimer = undefined;
    }, 3500);
  }
</script>

<div class="atlas-page atlas-ipo">
  <header class="atlas-watchlist__header atlas-ipo__header" bind:this={header}>
    <span class="atlas-ipo__title">IPO</span>

    <div class="atlas-ipo__ranges" role="group" aria-label="IPO listing range">
      {#each IPO_RANGES as range (range)}
        <button
          class="atlas-ipo__range"
          class:is-active={viewState.range === range}
          type="button"
          aria-pressed={viewState.range === range}
          disabled={viewState.status === "loading"}
          onclick={() => void chooseRange(range)}
        >
          {rangeLabels[range]}
        </button>
      {/each}
    </div>

    <button
      class="atlas-watchlist__header-action atlas-ipo__refresh"
      class:is-spinning={viewState.status === "loading"}
      type="button"
      aria-label="Refresh IPOs"
      title={refreshTitle}
      disabled={viewState.status === "loading"}
      onclick={() => void refresh()}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M20 11a8 8 0 1 1-2.34-5.66L20 8"
          fill="none"
          stroke="currentColor"
          stroke-width="1.7"
          stroke-linecap="round"
          stroke-linejoin="round"
        ></path>
        <path
          d="M20 3v5h-5"
          fill="none"
          stroke="currentColor"
          stroke-width="1.7"
          stroke-linecap="round"
          stroke-linejoin="round"
        ></path>
      </svg>
    </button>

    <div class="atlas-watchlist__overflow">
      <button
        class="atlas-watchlist__header-action atlas-watchlist__overflow-button atlas-ipo__columns-button"
        type="button"
        aria-haspopup="menu"
        aria-expanded={columnsOpen}
        aria-controls="atlas-ipo-columns"
        aria-label="IPO columns"
        title="IPO columns"
        onclick={() => (columnsOpen = !columnsOpen)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="5" cy="12" r="1.5" fill="currentColor"></circle>
          <circle cx="12" cy="12" r="1.5" fill="currentColor"></circle>
          <circle cx="19" cy="12" r="1.5" fill="currentColor"></circle>
        </svg>
      </button>

      {#if columnsOpen}
        <div
          class="atlas-watchlist__overflow-menu"
          id="atlas-ipo-columns"
          role="menu"
          aria-label="IPO columns"
        >
          <span class="atlas-watchlist__menu-label">Show columns</span>
          {#each IPO_COLUMNS as column (column.key)}
            <button
              class="atlas-watchlist__menu-item atlas-watchlist__overflow-item"
              type="button"
              role="menuitemcheckbox"
              aria-checked={!viewState.hiddenColumns.includes(column.key)}
              onclick={() => void toggleColumn(column.key)}
            >
              <span>{column.label}</span>
              {#if !viewState.hiddenColumns.includes(column.key)}
                <svg class="atlas-watchlist__check" viewBox="0 0 12 12" aria-hidden="true">
                  <path
                    d="M2.5 6.5 5 9l4.5-6"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.5"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  ></path>
                </svg>
              {/if}
            </button>
          {/each}
        </div>
      {/if}
    </div>
  </header>

  <IpoTable
    status={viewState.status}
    error={viewState.error}
    {rows}
    columns={visibleColumns}
    columnWidths={viewState.columnWidths}
    {sort}
    {selectedKey}
    onSort={toggleSort}
    onSelect={(row) => void selectRow(row)}
    onContextMenu={(event, symbol) => void openContextMenu(event, symbol)}
    onRetry={() => void refresh()}
    onColumnWidthsChange={(widths) => void saveColumnWidths(widths)}
  />

  <footer class="atlas-ipo__footer">
    <span>
      {viewState.status === "loading" && viewState.rows.length === 0
        ? "Loading…"
        : `${viewState.rows.length.toLocaleString("en-IN")} ${viewState.rows.length === 1 ? "IPO" : "IPOs"}`}
    </span>
  </footer>

  {#if createListOpen}
    <WatchlistCreateList
      onSave={createList}
      onClose={() => {
        createListOpen = false;
        createListSymbol = null;
      }}
    />
  {/if}

  {#if contextMenu}
    <WatchlistContextMenu
      symbol={contextMenu.symbol}
      x={contextMenu.x}
      y={contextMenu.y}
      {lists}
      activeId={activeListId}
      onAddToList={addContextToList}
      onRemoveFromList={removeContextFromList}
      onFocus={() => void focusContextSymbol()}
      onAddSymbol={addSymbolFromContext}
      onCreateList={createListFromContext}
      onAddSection={addSectionFromContext}
      onDelete={() => void deleteContextSymbol()}
      onClose={() => (contextMenu = null)}
    />
  {/if}

  {#if addSymbolOpen}
    <WatchlistAddSymbol
      listId={activeListId}
      colors={new Map()}
      existingSymbols={activeListId ? (lists[activeListId]?.symbols ?? []) : []}
      onAdded={() => void refreshWatchlists()}
      onRemoved={() => void refreshWatchlists()}
      onFocus={focusSymbol}
      onClose={() => (addSymbolOpen = false)}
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

  {#if toast}
    <div class="atlas-earnings__toast" role="status">{toast}</div>
  {/if}
</div>
