<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { CHARTINK_REFRESH_MS } from "@atlas/core/lib/chartink/protocol";
  import type {
    ChartInkAddScanInput,
    ChartInkState,
    ScanRow,
    ShortcutBindings,
    ShortcutGroup,
  } from "@atlas/core/lib/chartink/types";
  import { isEarningsWithinTradingSessions } from "@atlas/core/lib/earnings/flag";
  import { normalizeHalalSymbol } from "@atlas/core/lib/halal/parser";
  import type { HalalStockResult } from "@atlas/core/lib/halal/types";
  import type { ListSummary } from "@atlas/core/lib/watchlist/watchlist";
  import type { EarningsEvent, PlatformSymbol } from "@atlas/core/lib/earnings/types";
  import WatchlistConfirm from "../watchlist/WatchlistConfirm.svelte";
  import WatchlistCreateList from "../watchlist/WatchlistCreateList.svelte";
  import ChartInkAddScan from "./ChartInkAddScan.svelte";
  import ChartInkHeader from "./ChartInkHeader.svelte";
  import ChartInkShortcutGroups from "./ChartInkShortcutGroups.svelte";
  import ChartInkTable from "./ChartInkTable.svelte";
  import { filterHalalRows } from "./filter";
  import { sortScanRows, type ChartInkSortState } from "./sort";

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

  let root: HTMLDivElement;
  let viewState = $state<ChartInkState>(emptyState());
  let apiAvailable = $state(true);
  let activePlatform = $state<PlatformSymbol | null>(null);
  let sort = $state<ChartInkSortState | null>(null);
  let layout = $state<"full" | "compact" | "tiny">("full");
  let pageVisible = $state(true);
  let documentVisible = $state(true);
  let addOpen = $state(false);
  let groupsOpen = $state(false);
  let renameOpen = $state(false);
  let deleteOpen = $state(false);
  let groupLists = $state<ListSummary[]>([]);
  let groups = $state<ShortcutGroup[]>([]);
  let bindings = $state<ShortcutBindings>({});
  let toast = $state<string | null>(null);
  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  let chartCleanup: (() => void) | null = null;
  let selectGeneration = 0;
  let nextRefreshAt: number | null = null;
  let countdown = $state<number | null>(null);

  let activeScan = $derived(
    viewState.scans.find((scan) => scan.id === viewState.activeScanId) ?? null,
  );
  let hiddenColumns = $derived(new Set(activeScan?.hiddenColumns ?? []));
  let visibleColumns = $derived(
    viewState.columns.filter((column) => !hiddenColumns.has(column.key)),
  );
  let rows = $derived(sortScanRows(viewState.rows, sort));
  let halalStatuses = $state<Record<string, HalalStockResult>>({});
  let halalPending = $state<ReadonlySet<string>>(new Set());
  let earningsEvents = $state<EarningsEvent[]>([]);
  let halalSymbolsKey = $derived.by(() => {
    const unique: Record<string, true> = {};
    for (const row of rows) {
      const symbol = normalizeHalalSymbol(row.tradingSymbol);
      if (symbol) unique[symbol] = true;
    }
    return Object.keys(unique).sort().join("\0");
  });
  $effect(() => {
    const key = halalSymbolsKey;
    const api = window.atlasHalalStocks;
    if (!api) {
      halalStatuses = {};
      halalPending = new Set();
      return;
    }
    if (!key) {
      halalStatuses = {};
      halalPending = new Set();
      return;
    }

    const symbols = key.split("\0");
    halalPending = new Set(symbols);
    let active = true;
    void api
      .check(symbols)
      .then((results) => {
        if (!active) return;
        halalStatuses = Object.fromEntries(results.map((result) => [result.symbol, result]));
        halalPending = new Set();
      })
      .catch((error: unknown) => {
        if (!active) return;
        console.warn("[atlas:halal] screener status lookup failed", error);
        halalPending = new Set();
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
      const ticker = normalizeHalalSymbol(row.tradingSymbol);
      const dateKey = ticker ? dates[ticker] : undefined;
      if (dateKey) flags[row.tradingSymbol] = dateKey;
    }
    return flags;
  });

  let errorWithRows = $derived(!!viewState.error && viewState.rows.length > 0);
  let visibleRows = $derived(
    filterHalalRows(rows, halalStatuses, halalPending, viewState.showOnlyHalal),
  );
  let rowCountLabel = $derived.by(() => {
    const shown = visibleRows.length;
    const total = rows.length;
    if (viewState.showOnlyHalal && shown !== total) {
      return `${shown.toLocaleString("en-IN")} of ${total.toLocaleString("en-IN")} ${
        total === 1 ? "stock" : "stocks"
      }`;
    }
    return `${shown.toLocaleString("en-IN")} ${shown === 1 ? "stock" : "stocks"}`;
  });

  $effect(() => {
    const active = !!viewState.activeScanId;
    const shouldRun = apiAvailable && active && pageVisible && documentVisible && !viewState.error;
    if (!shouldRun) {
      nextRefreshAt = null;
      countdown = null;
      return;
    }

    const lastUpdated = untrack(() => viewState.updatedAt);
    const now = Date.now();
    if (!lastUpdated || now - lastUpdated >= CHARTINK_REFRESH_MS) {
      void refresh();
    } else {
      nextRefreshAt = lastUpdated + CHARTINK_REFRESH_MS;
      countdown = Math.max(1, Math.ceil((nextRefreshAt - now) / 1000));
    }

    // This countdown drives the page-owned live refresh. It only runs while the
    // ChartInk page is active and visible; there is no background alarm.
    const timer = setInterval(() => {
      if (window.document.visibilityState !== "visible") return;
      if (nextRefreshAt === null) return;

      const remaining = nextRefreshAt - Date.now();
      if (remaining <= 0) {
        void refresh();
      } else {
        countdown = Math.ceil(remaining / 1000);
      }
    }, 1000);

    return () => {
      clearInterval(timer);
      nextRefreshAt = null;
      countdown = null;
    };
  });

  onMount(() => {
    const api = window.atlasChartInk;
    if (!api) {
      apiAvailable = false;
      viewState = { ...viewState, status: "error", error: "ChartInk API is not available." };
      return;
    }

    const unsubscribe = api.subscribe((next) => {
      viewState = next;
    });
    const unsubscribeEarnings = window.atlasEarnings?.subscribe((next) => {
      earningsEvents = next.events;
    });

    void api.ready.then(() => {
      viewState = api.getState();
      void syncSelectionFromChart();
    });

    const pageDocument = root.ownerDocument;
    const viewWindow = pageDocument.defaultView;
    const ViewIntersectionObserver = viewWindow?.IntersectionObserver;
    const intersection = ViewIntersectionObserver
      ? new ViewIntersectionObserver(
          (entries) => {
            pageVisible = entries.some(
              (entry) => entry.isIntersecting && entry.intersectionRatio > 0,
            );
          },
          { threshold: 0 },
        )
      : null;
    intersection?.observe(root);

    const ViewResizeObserver = viewWindow?.ResizeObserver;
    const resize = ViewResizeObserver
      ? new ViewResizeObserver((entries) => {
          const width = entries[0]?.contentRect.width ?? 0;
          layout = width < 250 ? "tiny" : width < 320 ? "compact" : "full";
        })
      : null;
    resize?.observe(root);

    const onVisibilityChange = () => {
      documentVisible = window.document.visibilityState === "visible";
    };
    const onKeydown = (event: KeyboardEvent) => {
      void handleShortcutKey(event);
    };
    window.document.addEventListener("visibilitychange", onVisibilityChange);
    pageDocument.addEventListener("keydown", onKeydown);

    try {
      const chart = window.__atlas_tv?.activeChart?.();
      if (chart?.onSymbolChanged) {
        const subscription = chart.onSymbolChanged();
        if (subscription?.subscribe) {
          const onSymbolChanged = () => void syncSelectionFromChart();
          subscription.subscribe(null, onSymbolChanged);
          chartCleanup = () => {
            try {
              subscription.unsubscribe?.(null, onSymbolChanged);
            } catch (error) {
              console.warn("[atlas:chartink] Could not unsubscribe from chart symbols", error);
            }
          };
        }
      }
    } catch (error) {
      console.warn("[atlas:chartink] Could not subscribe to chart symbols", error);
    }

    return () => {
      unsubscribe();
      unsubscribeEarnings?.();
      chartCleanup?.();
      intersection?.disconnect();
      resize?.disconnect();
      window.document.removeEventListener("visibilitychange", onVisibilityChange);
      pageDocument.removeEventListener("keydown", onKeydown);
      if (toastTimer) clearTimeout(toastTimer);
    };
  });

  function api() {
    return window.atlasChartInk ?? null;
  }

  async function refresh(): Promise<void> {
    const chartInk = api();
    if (!chartInk) {
      apiAvailable = false;
      return;
    }

    scheduleNextRefresh();
    const state = await chartInk.refresh();
    if (!state.error) scheduleNextRefresh();
  }

  function scheduleNextRefresh(): void {
    nextRefreshAt = Date.now() + CHARTINK_REFRESH_MS;
    countdown = Math.ceil(CHARTINK_REFRESH_MS / 1000);
  }

  async function syncSelectionFromChart(): Promise<void> {
    const current = window.__atlas_tv?.activeChart?.()?.symbol?.();
    const platformSymbols = window.atlasPlatformSymbols;
    if (!current || !platformSymbols) {
      activePlatform = null;
      return;
    }
    activePlatform = await platformSymbols.toPlatform(current);
  }

  async function selectRow(row: ScanRow): Promise<void> {
    const generation = ++selectGeneration;
    if (!row.platform) {
      showToast(`${row.tradingSymbol} is not available on the NSE datafeed.`);
      return;
    }

    const platformSymbols = window.atlasPlatformSymbols;
    if (!platformSymbols) {
      showToast(`Could not open ${row.tradingSymbol} on this chart.`);
      return;
    }

    const resolved = await platformSymbols.resolve(row.platform);
    if (generation !== selectGeneration) return;
    if (!resolved) {
      showToast(`Could not open ${row.tradingSymbol} on this chart.`);
      return;
    }

    try {
      const chart = window.__atlas_tv?.activeChart?.();
      if (!chart?.setSymbol) throw new Error("Chart is not available.");
      await chart.setSymbol(resolved.hostSymbol);
      if (generation === selectGeneration) activePlatform = row.platform;
    } catch (error) {
      if (generation !== selectGeneration) return;
      console.warn("[atlas:chartink] Could not set the chart symbol", error);
      showToast(`Could not open ${row.tradingSymbol} on this chart.`);
    }
  }

  async function selectScan(id: string): Promise<void> {
    const chartInk = api();
    if (!chartInk || id === viewState.activeScanId) return;
    try {
      await chartInk.setActiveScan(id);
      sort = null;
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Could not switch scans.");
    }
  }

  async function addScan(input: ChartInkAddScanInput): Promise<void> {
    const chartInk = api();
    if (!chartInk) throw new Error("ChartInk API is not available.");
    await chartInk.addScan(input);
    sort = null;
  }

  async function toggleColumn(key: string, visible: boolean): Promise<void> {
    if (!visible && sort?.key === key) sort = null;
    await api()?.setColumnVisibility(key, visible);
  }

  async function toggleHalal(value: boolean): Promise<void> {
    const chartInk = api();
    if (!chartInk) return;
    try {
      await chartInk.setShowOnlyHalal(value);
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Could not save the halal filter.");
    }
  }

  async function openGroups(): Promise<void> {
    const chartInk = api();
    if (!chartInk) return;

    groups = chartInk.getShortcutGroups();
    bindings = chartInk.getShortcutBindings();
    const watchlist = window.atlasWatchlist;
    groupLists = watchlist
      ? Object.values(await watchlist.getAllLists()).filter(
          (list) => list.kind === "host" && !list.color,
        )
      : [];
    groupsOpen = true;
  }

  async function saveGroups(
    nextGroups: ShortcutGroup[],
    nextBindings: ShortcutBindings,
  ): Promise<void> {
    const chartInk = api();
    if (!chartInk) throw new Error("ChartInk API is not available.");
    await chartInk.saveShortcutConfiguration(nextGroups, nextBindings);
    groups = chartInk.getShortcutGroups();
    bindings = chartInk.getShortcutBindings();
    groupsOpen = false;
    showToast("Shortcut groups saved.");
  }

  async function renameScan(name: string): Promise<void> {
    const chartInk = api();
    const active = activeScan;
    if (!chartInk || !active) return;
    await chartInk.renameScan(active.id, name);
    renameOpen = false;
  }

  async function deleteScan(): Promise<void> {
    const chartInk = api();
    const active = activeScan;
    if (!chartInk || !active) return;
    await chartInk.removeScan(active.id);
    deleteOpen = false;
    if (chartInk.getState().activeScanId) await chartInk.refresh();
  }

  function onSort(key: string): void {
    if (sort?.key === key) {
      sort = { key, direction: sort.direction === "asc" ? "desc" : "asc" };
    } else {
      sort = { key, direction: "asc" };
    }
  }

  function handleShortcutKey(event: KeyboardEvent): void {
    if (!pageVisible || !documentVisible) return;
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key.length !== 1 || event.key < "1" || event.key > "9") return;

    const target = event.target instanceof Element ? event.target : null;
    if (!target || !root.contains(target)) return;
    if (target.closest("input, select, textarea, dialog[open]")) return;

    const row = focusedRow() ?? firstRow();
    if (!row) return;

    event.preventDefault();
    event.stopPropagation();
    void toggleShortcut(row, Number(event.key));
  }

  function focusedRow(): ScanRow | null {
    const active = root.ownerDocument.activeElement;
    if (!(active instanceof HTMLElement)) return null;
    const row = active.closest<HTMLElement>(".atlas-chartink__row");
    return row?.dataset.rowKey
      ? (viewState.rows.find((item) => item.key === row.dataset.rowKey) ?? null)
      : null;
  }

  function firstRow(): ScanRow | null {
    const row = root.querySelector<HTMLElement>(".atlas-chartink__row");
    if (!row) return null;
    row.focus();
    return viewState.rows.find((item) => item.key === row.dataset.rowKey) ?? null;
  }

  async function toggleShortcut(row: ScanRow, key: number): Promise<void> {
    const chartInk = api();
    const platformSymbols = window.atlasPlatformSymbols;
    if (!chartInk) return;
    if (!row.platform || !platformSymbols) {
      showToast(`${row.tradingSymbol} is not available on the NSE datafeed.`);
      return;
    }

    const resolved = await platformSymbols.resolve(row.platform);
    if (!resolved) {
      showToast(`Could not resolve ${row.tradingSymbol} on this chart.`);
      return;
    }

    try {
      const result = await chartInk.toggleShortcut(key, resolved.hostSymbol);
      if (result.action === "not-configured") return;
      if (result.action === "unavailable") {
        showToast(`The watchlist for key ${key} is not available.`);
        return;
      }

      if (result.action === "added") {
        showToast(`Added ${row.tradingSymbol} to ${result.listTitle}.`);
      } else if (result.action === "removed") {
        showToast(`Removed ${row.tradingSymbol} from ${result.listTitle}.`);
      } else if (result.action === "moved") {
        showToast(
          `Moved ${row.tradingSymbol} from ${result.fromListTitle} to ${result.listTitle}.`,
        );
      }
    } catch (error) {
      console.warn("[atlas:chartink] Could not update the watchlist", error);
      showToast(error instanceof Error ? error.message : "Could not update the watchlist.");
    }
  }

  function showToast(message: string): void {
    toast = message;
    if (toastTimer) clearTimeout(toastTimer);

    // Transient feedback for a chart-link or watchlist action.
    toastTimer = setTimeout(() => {
      toast = null;
      toastTimer = undefined;
    }, 3500);
  }
</script>

<div class="atlas-page atlas-chartink" data-layout={layout} bind:this={root}>
  <ChartInkHeader
    scans={viewState.scans}
    activeId={viewState.activeScanId}
    loading={viewState.status === "loading"}
    updatedAt={viewState.updatedAt}
    columns={viewState.columns}
    hiddenColumns={activeScan?.hiddenColumns ?? []}
    onSelectScan={(id) => void selectScan(id)}
    onAddScan={() => (addOpen = true)}
    onRefresh={() => void refresh()}
    onRename={() => (renameOpen = true)}
    onDelete={() => (deleteOpen = true)}
    onToggleColumn={(key, visible) => void toggleColumn(key, visible)}
    onToggleHalal={(value) => void toggleHalal(value)}
    onOpenGroups={() => void openGroups()}
    showOnlyHalal={viewState.showOnlyHalal}
  />

  {#if errorWithRows}
    <div class="atlas-chartink__error">
      <span>{viewState.error}</span>
      <button type="button" onclick={() => void refresh()}>Retry</button>
    </div>
  {/if}

  <ChartInkTable
    status={viewState.status}
    error={viewState.error}
    columns={visibleColumns}
    rows={visibleRows}
    {sort}
    {halalStatuses}
    {earningsDates}
    selected={activePlatform}
    hasActiveScan={!!activeScan}
    columnWidths={activeScan?.columnWidths ?? {}}
    emptyLabel={viewState.showOnlyHalal && viewState.rows.length > 0
      ? "No halal stocks in this scan."
      : "No matches in this scan."}
    {onSort}
    onSelect={(row) => void selectRow(row)}
    onRetry={() => void refresh()}
    onColumnWidthsChange={(widths) => void api()?.setColumnWidths(widths)}
  />

  {#if activeScan}
    <footer class="atlas-chartink__footer">
      <span>
        {viewState.status === "loading" && visibleRows.length === 0 ? "Scanning…" : rowCountLabel}
      </span>
      <span class="atlas-chartink__refresh-count">
        {#if viewState.status === "loading"}
          Refreshing…
        {:else if viewState.error}
          Refresh paused
        {:else if countdown !== null}
          Refresh in {countdown}s
        {/if}
      </span>
    </footer>
  {/if}

  {#if addOpen}
    <ChartInkAddScan onAdd={addScan} onClose={() => (addOpen = false)} />
  {/if}

  {#if renameOpen && activeScan}
    <WatchlistCreateList
      heading="Rename scan"
      initialTitle={activeScan.name}
      onSave={renameScan}
      onClose={() => (renameOpen = false)}
    />
  {/if}

  {#if deleteOpen && activeScan}
    <WatchlistConfirm
      heading="Delete scan"
      message={`Delete ${activeScan.name}? ChartInk itself is not changed.`}
      onConfirm={deleteScan}
      onClose={() => (deleteOpen = false)}
    />
  {/if}

  {#if groupsOpen}
    <ChartInkShortcutGroups
      {groups}
      {bindings}
      lists={groupLists}
      onSave={saveGroups}
      onClose={() => (groupsOpen = false)}
    />
  {/if}

  {#if toast}
    <div class="atlas-chartink__toast" role="status">{toast}</div>
  {/if}
</div>
