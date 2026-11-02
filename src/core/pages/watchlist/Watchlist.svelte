<script lang="ts">
  import { onMount } from "svelte";
  import { SvelteMap, SvelteSet } from "svelte/reactivity";
  import type { ResolvedSymbol } from "../../../../types/symbols";
  import type { ListSnapshot, ListSummary, WatchlistPageData } from "../../../../types/watchlist";
  import type { Watchlist } from "../../lib/watchlist/watchlist";
  import WatchlistHeader from "./WatchlistHeader.svelte";
  import WatchlistTable from "./WatchlistTable.svelte";
  import type { WatchlistRow, WatchlistStatus } from "./types";

  let root: HTMLDivElement;
  let lists = $state<Record<string, ListSummary>>({});
  let activeId = $state<string | null>(null);
  let snapshot = $state<ListSnapshot | null>(null);
  let loading = $state(true);
  let error = $state("");
  let menuOpen = $state(false);
  let failedLogos = $state<Record<string, boolean>>({});
  let activeSymbol = $state<string | null>(null);
  const resolvedBySymbol = new SvelteMap<string, ResolvedSymbol>();

  const collapsedByList = new SvelteMap<string, SvelteSet<string>>();
  const emptyCollapsed = new SvelteSet<string>();
  let generation = 0;
  let chartCleanup: (() => void) | null = null;

  let rows = $derived(buildRows(snapshot, resolvedBySymbol, collapsedFor(snapshot?.id ?? null)));
  let status: WatchlistStatus = $derived(
    error
      ? "error"
      : loading
        ? "loading"
        : Object.keys(lists).length
          ? snapshot
            ? "ready"
            : "no-active"
          : "empty",
  );

  function api(): Watchlist | null {
    return window.atlasWatchlist ?? null;
  }

  function titleFor(id: string | null): string {
    if (!id) return "Watchlist";
    return lists[id]?.title ?? snapshot?.title ?? "Watchlist";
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

  function buildRows(
    list: ListSnapshot | null,
    resolved: SvelteMap<string, ResolvedSymbol>,
    collapsed: SvelteSet<string>,
  ): WatchlistRow[] {
    if (!list) return [];

    const next: WatchlistRow[] = [];
    let hidden = false;
    let sectionIndex = 0;

    for (const item of list.symbols) {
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
        resolved: resolved.get(item) ?? null,
        hidden,
      });
    }

    return next;
  }

  function pruneCollapsed(
    nextLists: Record<string, ListSummary>,
    nextActiveId: string | null,
  ): void {
    for (const id of [...collapsedByList.keys()]) {
      if (!(id in nextLists) && id !== nextActiveId) collapsedByList.delete(id);
    }
  }

  function syncResolved(list: ListSnapshot | null, previousId: string | null): void {
    if (!list || list.id !== previousId) {
      resolvedBySymbol.clear();
      return;
    }

    const symbols = new Set(list.symbols);
    for (const symbol of [...resolvedBySymbol.keys()]) {
      if (!symbols.has(symbol)) resolvedBySymbol.delete(symbol);
    }
  }

  async function resolveRows(list: ListSnapshot, gen: number): Promise<void> {
    const symbolsApi = window.atlasSymbols;
    if (!symbolsApi) return;

    const pending = [
      ...new Set(
        list.symbols.filter((symbol) => !symbol.startsWith("###") && !resolvedBySymbol.has(symbol)),
      ),
    ];
    if (!pending.length) return;

    const resolved = await symbolsApi.resolveMany(pending);
    if (gen !== generation || snapshot?.id !== list.id) return;

    for (const item of resolved) resolvedBySymbol.set(item.symbol, item);
  }

  function toggleSection(key: string): void {
    const listId = snapshot?.id;
    if (!listId) return;

    const collapsed = collapseSet(listId);
    if (collapsed.has(key)) collapsed.delete(key);
    else collapsed.add(key);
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

  function applyPage(data: WatchlistPageData, gen: number): void {
    const previousId = snapshot?.id ?? null;

    pruneCollapsed(data.lists, data.activeId);
    lists = data.lists;
    activeId = data.activeId;
    snapshot = data.snapshot;
    activeSymbol = readChartSymbol();
    loading = false;
    syncResolved(data.snapshot, previousId);

    if (data.snapshot) void resolveRows(data.snapshot, gen);
  }

  async function loadPage(expectedId?: string): Promise<void> {
    const watchlist = api();
    if (!watchlist) {
      loading = false;
      error = "Watchlist API is not available.";
      return;
    }

    const gen = ++generation;
    if (!snapshot) loading = true;

    try {
      const data = await watchlist.getPageData();
      if (gen !== generation) return;

      if (expectedId && data.activeId !== expectedId) {
        loading = false;
        error = "The host did not switch watchlists.";
        return;
      }

      error = "";
      applyPage(data, gen);
    } catch (reason) {
      if (gen !== generation) return;
      loading = false;
      error = reason instanceof Error ? reason.message : "Could not load the watchlist.";
    }
  }

  function toggleMenu(): void {
    if (!Object.keys(lists).length) return;
    const opening = !menuOpen;
    menuOpen = opening;
    if (opening) void loadPage();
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

    const onPointerDown = (event: PointerEvent): void => {
      if (!menuOpen) return;
      const target = event.target as Node | null;
      if (target && switcher?.contains(target)) return;
      closeMenu();
    };

    const onKeydown = (event: KeyboardEvent): void => {
      if (event.key === "Escape" && menuOpen) closeMenu(true);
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
