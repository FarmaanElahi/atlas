<script lang="ts">
  import { onMount } from "svelte";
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

  const collapsed = new Set<string>();
  let generation = 0;
  let chartCleanup: (() => void) | null = null;

  function api(): Watchlist | null {
    return window.atlasWatchlist ?? null;
  }

  function titleFor(id: string | null): string {
    if (!id) return "Watchlist";
    return lists[id]?.title ?? snapshot?.title ?? "Watchlist";
  }

  function buildRows(symbols: string[]): WatchlistRow[] {
    const next: WatchlistRow[] = [];
    let sectionCollapsed = false;

    for (const item of symbols) {
      if (item.startsWith("###")) {
        const title = item.slice(3).trim() || "Section";
        sectionCollapsed = collapsed.has(title);
        next.push({ kind: "section", title, collapsed: sectionCollapsed });
        continue;
      }

      if (!sectionCollapsed) next.push({ kind: "symbol", symbol: item, resolved: null });
    }

    return next;
  }

  async function resolveRows(): Promise<void> {
    const symbolsApi = window.atlasSymbols;
    if (!symbolsApi) return;

    const gen = generation;
    const symbols: string[] = [];
    for (const row of rows) {
      if (row.kind === "symbol") symbols.push(row.symbol);
    }
    if (!symbols.length) return;

    const resolved = await symbolsApi.resolveMany(symbols);
    if (gen !== generation) return;

    const bySymbol = new Map(resolved.map((item) => [item.symbol, item]));
    rows = rows.map((row) =>
      row.kind === "symbol" ? { ...row, resolved: bySymbol.get(row.symbol) ?? null } : row,
    );
  }

  function rebuildRows(): void {
    if (!snapshot) {
      rows = [];
      return;
    }

    rows = buildRows(snapshot.symbols);
    void resolveRows();
  }

  function toggleSection(title: string): void {
    if (collapsed.has(title)) collapsed.delete(title);
    else collapsed.add(title);
    rebuildRows();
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

  async function loadActive(): Promise<void> {
    const watchlist = api();
    if (!watchlist) return;

    const gen = ++generation;
    if (!activeId) {
      snapshot = null;
      rows = [];
      status = Object.keys(lists).length ? "ready" : "empty";
      return;
    }

    const list = await watchlist.getList(activeId);
    if (gen !== generation) return;

    if (!list) {
      snapshot = null;
      rows = [];
      status = "empty";
      return;
    }

    snapshot = list;
    rows = buildRows(list.symbols);
    activeSymbol = readChartSymbol();
    status = "ready";
    await resolveRows();
  }

  async function refreshLists(): Promise<void> {
    const watchlist = api();
    if (!watchlist) return;

    try {
      lists = await watchlist.getAllLists();
      const id = await watchlist.getActiveListId();
      activeId = id && lists[id] ? id : (Object.keys(lists)[0] ?? null);
      await loadActive();
    } catch (error) {
      console.warn("[atlas:watchlist] Could not refresh the lists", error);
    }
  }

  async function load(): Promise<void> {
    const watchlist = api();
    if (!watchlist) {
      status = "error";
      error = "Watchlist API is not available.";
      return;
    }

    try {
      lists = await watchlist.getAllLists();
      const id = await watchlist.getActiveListId();
      activeId = id && lists[id] ? id : (Object.keys(lists)[0] ?? null);
      await loadActive();
    } catch (reason) {
      status = "error";
      error = reason instanceof Error ? reason.message : "Could not load the watchlist.";
    }
  }

  function toggleMenu(): void {
    if (!Object.keys(lists).length) return;
    const opening = !menuOpen;
    menuOpen = opening;
    if (opening) void refreshLists();
  }

  async function switchList(id: string): Promise<void> {
    const watchlist = api();
    if (!watchlist || id === activeId) {
      menuOpen = false;
      return;
    }

    menuOpen = false;
    const previous = activeId;
    activeId = id;

    try {
      await watchlist.setActiveList(id);
      await loadActive();
    } catch (reason) {
      activeId = previous;
      console.warn("[atlas:watchlist] Could not switch lists", reason);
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
      if (event.key === "Escape") {
        menuOpen = false;
        return;
      }
      if (menuOpen) return;
      if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;

      const buttons = [...root.querySelectorAll<HTMLButtonElement>(".atlas-watchlist__row")];
      if (!buttons.length) return;

      const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
      let next = current;

      if (event.key === "ArrowDown") {
        next = current < 0 ? 0 : Math.min(current + 1, buttons.length - 1);
      } else if (event.key === "ArrowUp") {
        next = current <= 0 ? 0 : current - 1;
      } else if (event.key === "Home") {
        next = 0;
      } else if (event.key === "End") {
        next = buttons.length - 1;
      }

      event.preventDefault();
      const button = buttons[next];
      button?.focus();
      button?.click();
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

    void load();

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
  />

  <div class="atlas-watchlist__body">
    <div class="atlas-watchlist__rail" hidden></div>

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
