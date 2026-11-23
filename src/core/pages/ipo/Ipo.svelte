<script lang="ts">
  import { onMount, setContext } from "svelte";
  import { Button } from "@ui-sdk/svelte/button";
  import {
    Menu,
    MenuCheckboxItem,
    MenuContent,
    MenuGroup,
    MenuGroupLabel,
    MenuItem,
    MenuItemIndicator,
    MenuSeparator,
    MenuTrigger,
    createMenuController,
  } from "@ui-sdk/svelte/menu";
  import {
    SegmentedControl,
    SegmentedControlIndicator,
    SegmentedControlItem,
  } from "@ui-sdk/svelte/segmented-control";
  import { Toast, ToastRegion, ToastTitle, toast } from "@ui-sdk/svelte/toast";
  import { IPO_COLUMNS, type IpoColumnKey } from "@atlas/core/lib/ipo/columns";
  import type { IpoRange } from "@atlas/core/lib/ipo/protocol";
  import { IPO_RANGES } from "@atlas/core/lib/ipo/protocol";
  import type { IpoRow as IpoRowData, IpoState } from "@atlas/core/lib/ipo/types";
  import type { PlatformSymbol } from "@atlas/core/lib/earnings/types";
  import {
    COLOR_NAMES,
    type ColorName,
    type ListSummary,
  } from "@atlas/core/lib/watchlist/watchlist";
  import WatchlistAddSection from "../watchlist/WatchlistAddSection.svelte";
  import WatchlistAddSymbol from "../watchlist/WatchlistAddSymbol.svelte";
  import WatchlistCreateList from "../watchlist/WatchlistCreateList.svelte";
  import { COLOR_HEX } from "@atlas/core/components/color-ribbon/colors";
  import { SYMBOL_MENU, type SymbolMenuPayload } from "../watchlist/symbol-menu";
  import IpoTable from "./IpoTable.svelte";
  import { ipoLayoutForWidth, visibleIpoColumns, type IpoLayout } from "./layout";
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

  let root: HTMLDivElement;
  let layout = $state<IpoLayout>("full");

  let viewState = $state<IpoState>({
    status: "idle",
    range: 7,
    hiddenColumns: [],
    columnWidths: {},
    rows: [],
    fetchedAt: null,
    error: null,
  });
  let sort = $state<IpoSortState | null>(null);
  let selectedKey = $state<string | null>(null);
  let lists = $state<Record<string, ListSummary>>({});
  let activeListId = $state<string | null>(null);
  let contextSymbol = $state<string | null>(null);
  let contextColor = $state<ColorName | null>(null);
  let createListOpen = $state(false);
  let createListSymbol: string | null = null;
  let addSymbolOpen = $state(false);
  let addSectionOpen = $state(false);
  let sectionAfterSymbol: string | null = null;

  const symbolMenu = createMenuController<SymbolMenuPayload>();
  setContext(SYMBOL_MENU, symbolMenu);

  let refreshTitle = $derived(viewState.status === "loading" ? "Refreshing IPOs…" : "Refresh IPOs");
  let contextLists = $derived(Object.values(lists).filter((list) => list.kind === "host"));
  let contextTitle = $derived(contextSymbol?.split(":").at(-1)?.trim() || contextSymbol || "");
  let visibleColumns = $derived(
    IPO_COLUMNS.map((column) => column.key).filter((key) => !viewState.hiddenColumns.includes(key)),
  );
  let rows = $derived(sortIpoRows(viewState.rows, sort));

  // The host widget bar is often ~400px wide. The table drops the
  // lower-priority columns there; the Columns menu keeps the saved choice.
  let tableColumns = $derived(visibleIpoColumns(layout, visibleColumns));

  onMount(() => {
    const ViewResizeObserver = root.ownerDocument.defaultView?.ResizeObserver;
    const observer = ViewResizeObserver
      ? new ViewResizeObserver((entries) => {
          layout = ipoLayoutForWidth(entries[0]?.contentRect.width ?? 0);
        })
      : null;
    observer?.observe(root);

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

    return () => {
      unsubscribe();
      observer?.disconnect();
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

  function onContextOpen(open: boolean): void {
    if (!open) {
      contextSymbol = null;
      return;
    }
    contextSymbol = symbolMenu.getPayload()?.symbol ?? null;
    contextColor = null;
    void refreshWatchlists();
  }

  $effect(() => {
    const symbol = contextSymbol;
    if (!symbol) return;
    let active = true;
    void window.atlasWatchlist
      ?.getSymbolColor(symbol)
      .then((color) => {
        if (active) contextColor = color;
      })
      .catch(() => {
        if (active) contextColor = null;
      });
    return () => {
      active = false;
    };
  });

  async function setContextColor(color: ColorName | null): Promise<void> {
    const watchlist = window.atlasWatchlist;
    const symbol = contextSymbol;
    if (!watchlist || !symbol) return;
    try {
      await watchlist.setSymbolColor(symbol, color);
      if (color) await watchlist.setLastColor(color);
      contextColor = color;
    } catch (error) {
      console.warn("[atlas:ipo] Could not change symbol flag", error);
    }
  }

  async function addSymbolToList(listId: string, symbol: string): Promise<void> {
    await window.atlasWatchlist?.addSymbolToList(listId, symbol);
    await refreshWatchlists();
  }

  async function removeSymbolFromList(listId: string, symbol: string): Promise<void> {
    await window.atlasWatchlist?.removeSymbolFromList(listId, symbol);
    await refreshWatchlists();
  }

  function onContextAction(value: string): void {
    const symbol = contextSymbol;
    if (!symbol) return;
    if (value === "unflag") void setContextColor(null);
    else if (value === "focus") void focusSymbol(symbol);
    else if (value === "create-list") openCreateList(symbol);
    else if (value === "add-section") addSectionFromContext(symbol);
    else if (value === "add-symbol") addSymbolOpen = true;
    else if (value === "delete") void deleteSymbol(symbol);
  }

  function onContextChecked(checked: boolean, details: { value: unknown }): void {
    const symbol = contextSymbol;
    if (!symbol) return;
    const value = String(details.value);
    if (value.startsWith("list:")) {
      const listId = value.slice(5);
      void (checked ? addSymbolToList(listId, symbol) : removeSymbolFromList(listId, symbol));
    } else if (value.startsWith("color:")) {
      void setContextColor(checked ? (value.slice(6) as ColorName) : null);
    }
  }

  async function focusSymbol(symbol: string): Promise<void> {
    try {
      await window.__atlas_tv?.activeChart?.()?.setSymbol?.(symbol);
    } catch (error) {
      console.warn("[atlas:ipo] could not focus symbol", error);
    }
  }

  function openCreateList(symbol: string): void {
    createListSymbol = symbol;
    createListOpen = true;
  }

  function addSectionFromContext(symbol: string): void {
    sectionAfterSymbol = symbol;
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

  async function deleteSymbol(symbol: string): Promise<void> {
    const listId = activeListId;
    if (!listId) return;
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
    toast(message);
  }
</script>

<div class="atlas-page atlas-ipo" bind:this={root}>
  <header class="atlas-watchlist__header atlas-ipo__header">
    <span class="atlas-ipo__title">IPO</span>

    <SegmentedControl
      class="atlas-ipo__ranges"
      aria-label="IPO listing range"
      value={String(viewState.range)}
      onValueChange={(value) => void chooseRange(Number(value) as IpoRange)}
    >
      <SegmentedControlIndicator />
      {#each IPO_RANGES as range (range)}
        <SegmentedControlItem
          class="atlas-ipo__range-item"
          value={String(range)}
          disabled={viewState.status === "loading"}
        >
          {rangeLabels[range]}
        </SegmentedControlItem>
      {/each}
    </SegmentedControl>

    <Button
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
    </Button>

    <Menu
      onCheckedChange={(checked, details) => {
        const key = details.value as IpoColumnKey;
        const visible = !viewState.hiddenColumns.includes(key);
        if (checked !== visible) void toggleColumn(key);
      }}
    >
      <MenuTrigger aria-label="IPO columns">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="5" cy="12" r="1.5" fill="currentColor"></circle>
          <circle cx="12" cy="12" r="1.5" fill="currentColor"></circle>
          <circle cx="19" cy="12" r="1.5" fill="currentColor"></circle>
        </svg>
      </MenuTrigger>
      <MenuContent align="end">
        <MenuGroup>
          <MenuGroupLabel>Show columns</MenuGroupLabel>
          {#each IPO_COLUMNS as column (column.key)}
            <MenuCheckboxItem
              value={column.key}
              checked={!viewState.hiddenColumns.includes(column.key)}
            >
              <MenuItemIndicator keepMounted>
                <svg viewBox="0 0 12 12" aria-hidden="true">
                  <path
                    d="M2.5 6.5 5 9l4.5-6"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.5"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  ></path>
                </svg>
              </MenuItemIndicator>
              {column.label}
            </MenuCheckboxItem>
          {/each}
        </MenuGroup>
      </MenuContent>
    </Menu>
  </header>

  <IpoTable
    status={viewState.status}
    error={viewState.error}
    {rows}
    columns={tableColumns}
    columnWidths={viewState.columnWidths}
    {sort}
    {selectedKey}
    onSort={toggleSort}
    onSelect={(row) => void selectRow(row)}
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

  <Menu
    controller={symbolMenu}
    onOpenChange={onContextOpen}
    onAction={onContextAction}
    onCheckedChange={onContextChecked}
  >
    <MenuContent side="bottom" align="start" sideOffset={2}>
      <MenuGroup>
        <MenuGroupLabel>Flag {contextTitle}</MenuGroupLabel>
        {#each COLOR_NAMES as color (color)}
          <MenuCheckboxItem value={`color:${color}`} checked={contextColor === color}>
            <MenuItemIndicator keepMounted>
              <svg viewBox="0 0 12 12" aria-hidden="true">
                <path
                  d="M2.5 6.5 5 9l4.5-6"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                ></path>
              </svg>
            </MenuItemIndicator>
            <span
              class="atlas-symbol-color-ribbon__swatch"
              style:background={COLOR_HEX[color]}
              aria-hidden="true"
            ></span>
            {color}
          </MenuCheckboxItem>
        {/each}
        <MenuItem value="unflag" disabled={!contextColor} destructive>Clear flag</MenuItem>
      </MenuGroup>

      {#if contextLists.length}
        <MenuSeparator />
        <MenuGroup>
          <MenuGroupLabel>Add {contextTitle} to watchlist</MenuGroupLabel>
          {#each contextLists as list (list.id)}
            <MenuCheckboxItem
              value={`list:${list.id}`}
              checked={list.symbols?.includes(contextSymbol ?? "") ?? false}
            >
              <MenuItemIndicator keepMounted>
                <svg viewBox="0 0 12 12" aria-hidden="true">
                  <path
                    d="M2.5 6.5 5 9l4.5-6"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.5"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  ></path>
                </svg>
              </MenuItemIndicator>
              {list.title}
            </MenuCheckboxItem>
          {/each}
        </MenuGroup>
      {/if}

      <MenuSeparator />
      <MenuItem value="focus">Focus</MenuItem>
      <MenuItem value="create-list">Create new list…</MenuItem>

      {#if activeListId}
        <MenuSeparator />
        <MenuItem value="add-section">Add a section</MenuItem>
        <MenuItem value="add-symbol">Add symbol</MenuItem>
        <MenuSeparator />
        <MenuItem value="delete" destructive>Delete {contextTitle}</MenuItem>
      {/if}
    </MenuContent>
  </Menu>

  {#if addSymbolOpen}
    <WatchlistAddSymbol
      listId={activeListId}
      colors={new Map()}
      existingSymbols={activeListId ? (lists[activeListId]?.symbols ?? []) : []}
      onAdded={() => void refreshWatchlists()}
      onRemoved={(symbol) => {
        if (activeListId) void removeSymbolFromList(activeListId, symbol);
      }}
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
</div>

<ToastRegion>
  <Toast>
    <ToastTitle />
  </Toast>
</ToastRegion>
