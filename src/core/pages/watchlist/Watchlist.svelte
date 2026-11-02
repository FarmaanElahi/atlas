<script lang="ts">
  import { onMount } from "svelte";
  import { SvelteMap, SvelteSet } from "svelte/reactivity";
  import type { ResolvedSymbol } from "../../../../types/symbols";
  import type { ListSnapshot, ListSummary } from "../../../../types/watchlist";
  import type { Watchlist } from "../../lib/watchlist/watchlist";
  import WatchlistHeader from "./WatchlistHeader.svelte";
  import WatchlistTable from "./WatchlistTable.svelte";
  import type { WatchlistRow, WatchlistStatus } from "./types";

  let root: HTMLDivElement;
  let lists = $state<Record<string, ListSummary>>({});
  let activeId = $state<string | null>(null);
  let snapshot = $state<ListSnapshot | null>(null);
  let rows = $state<WatchlistRow[]>([]);
  let status = $state<WatchlistStatus>("loading");
  let error = $state("");
  let menuOpen = $state(false);
  let failedLogos = $state<Record<string, boolean>>({});
  let activeSymbol = $state<string | null>(null);

  const collapsedByList = new SvelteMap<string, SvelteSet<string>>();
  let generation = 0;
  let chartCleanup: (() => void) | null = null;

  function api(): Watchlist | null {
    return window.atlasWatchlist ?? null;
  }

  function titleFor(id: string | null): string {
    if (!id) return "Watchlist";
    return lists[id]?.title ?? snapshot?.title ?? "Watchlist";
  }

  function collapseSet(listId: string): SvelteSet<string> {
    let set = collapsedByList.get(listId);
    if (!set) {
      set = new SvelteSet();
      collapsedByList.set(listId, set);
    }
    return set;
  }

  function buildRows(
    listId: string,
    symbols: string[],
    resolvedBySymbol?: Map<string, ResolvedSymbol>,
  ): WatchlistRow[] {
    const next: WatchlistRow[] = [];
    const collapsed = collapseSet(listId);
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

      next.push({
        kind: "symbol",
        symbol: item,
        resolved: resolvedBySymbol?.get(item) ?? null,
        hidden,
      });
    }

    return next;
  }

  async function resolveRows(): Promise<void> {
    const symbolsApi = window.atlasSymbols;
    if (!symbolsApi) return;

    const gen = generation;
    const pending: string[] = [];
    for (const row of rows) {
      if (row.kind === "symbol" && row.resolved === null) pending.push(row.symbol);
    }
    if (!pending.length) return;

    const resolved = await symbolsApi.resolveMany(pending);
    if (gen !== generation) return;

    const bySymbol = new Map(resolved.map((item) => [item.symbol, item]));
    rows = rows.map((row) =>
      row.kind === "symbol" && row.resolved === null
        ? { ...row, resolved: bySymbol.get(row.symbol) ?? null }
        : row,
    );
  }

  function toggleSection(key: string): void {
    if (!snapshot) return;

    const collapsed = collapseSet(snapshot.id);
    if (collapsed.has(key)) collapsed.delete(key);
    else collapsed.add(key);

    const resolvedBySymbol = new SvelteMap<string, ResolvedSymbol>();
    for (const row of rows) {
      if (row.kind === "symbol" && row.resolved) resolvedBySymbol.set(row.symbol, row.resolved);
    }

    rows = buildRows(snapshot.id, snapshot.symbols, resolvedBySymbol);
  }

  function markLogoFailed(symbol: string): void {
    failedLogos = { ...failedLogos, [symbol]: true };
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

  function applySnapshot(list: ListSnapshot | null): void {
    snapshot = list;

    if (!list) {
      rows = [];
      status = Object.keys(lists).length ? "no-active" : "empty";
      return;
    }

    rows = buildRows(list.id, list.symbols);
    activeSymbol = readChartSymbol();
    status = "ready";
    void resolveRows();
  }

  async function loadPage(): Promise<void> {
    const watchlist = api();
    if (!watchlist) {
      status = "error";
      error = "Watchlist API is not available.";
      return;
    }

    const gen = ++generation;
    try {
      const data = await watchlist.getPageData();
      if (gen !== generation) return;

      lists = data.lists;
      activeId = data.activeId;
      applySnapshot(data.snapshot);
    } catch (reason) {
      if (gen !== generation) return;
      status = "error";
      error = reason instanceof Error ? reason.message : "Could not load the watchlist.";
    }
  }

  async function loadActive(): Promise<void> {
    const watchlist = api();
    if (!watchlist) return;

    const gen = ++generation;
    try {
      const list = activeId ? await watchlist.getList(activeId) : null;
      if (gen !== generation) return;
      applySnapshot(list);
    } catch (reason) {
      if (gen !== generation) return;
      status = "error";
      error = reason instanceof Error ? reason.message : "Could not load the watchlist.";
    }
  }

  function toggleMenu(): void {
    if (!Object.keys(lists).length) return;
    const opening = !menuOpen;
    menuOpen = opening;
    if (opening) void loadPage();
  }

  function closeMenu(): void {
    menuOpen = false;
  }

  async function switchList(id: string): Promise<void> {
    const watchlist = api();
    if (!watchlist || id === activeId) {
      menuOpen = false;
      return;
    }

    menuOpen = false;
    const previous = activeId;

    try {
      await watchlist.setActiveList(id);
      const confirmed = await watchlist.getActiveListId();

      if (confirmed !== id) {
        activeId = previous;
        status = "error";
        error = "The host did not switch watchlists.";
        return;
      }

      activeId = id;
      await loadActive();
    } catch (reason) {
      activeId = previous;
      status = "error";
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

    const onPointerDown = (event: PointerEvent): void => {
      if (!menuOpen) return;
      const target = event.target as Node | null;
      if (target && switcher?.contains(target)) return;
      menuOpen = false;
    };

    const onKeydown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") menuOpen = false;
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

    void loadPage();

    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeydown);
      chartCleanup?.();
    };
  });
</script>

<div class="atlas-page atlas-watchlist" bind:this={root}>
  <WatchlistHeader
    title={titleFor(activeId)}
    {lists}
    {activeId}
    {menuOpen}
    disabled={Object.keys(lists).length === 0}
    onToggle={toggleMenu}
    onSelect={switchList}
    onClose={closeMenu}
  />

  <div class="atlas-watchlist__body">
    <WatchlistTable
      {status}
      {error}
      {rows}
      {activeSymbol}
      logoFailures={failedLogos}
      onSelectSymbol={selectSymbol}
      onLogoError={markLogoFailed}
      onToggleSection={toggleSection}
    />
  </div>
</div>
