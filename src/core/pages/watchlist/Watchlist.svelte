<script lang="ts">
  import { onMount } from "svelte";
  import type { ResolvedSymbol } from "../../../../types/symbols";
  import type { ListSnapshot, ListSummary } from "../../../../types/watchlist";
  import type { Watchlist } from "../../lib/watchlist";

  type Row =
    | { kind: "section"; title: string; collapsed: boolean }
    | { kind: "symbol"; symbol: string; resolved: ResolvedSymbol | null };

  let root: HTMLDivElement;
  let lists = $state<Record<string, ListSummary>>({});
  let activeId = $state<string | null>(null);
  let snapshot = $state<ListSnapshot | null>(null);
  let rows = $state<Row[]>([]);
  let status = $state<"loading" | "ready" | "empty" | "error">("loading");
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

  function initial(name: string): string {
    const first = Array.from(name.trim())[0] ?? "?";
    return first.toUpperCase();
  }

  function buildRows(symbols: string[]): Row[] {
    const next: Row[] = [];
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

    void load();

    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeydown);
      chartCleanup?.();
    };
  });
</script>

<div class="atlas-page atlas-watchlist" bind:this={root}>
  <header class="atlas-watchlist__header">
    <div class="atlas-watchlist__switcher">
      <button
        class="atlas-watchlist__switcher-button"
        type="button"
        aria-haspopup="listbox"
        aria-expanded={menuOpen}
        disabled={Object.keys(lists).length === 0}
        onclick={toggleMenu}
      >
        <span class="atlas-watchlist__switcher-title">{titleFor(activeId)}</span>
        <svg
          class="atlas-watchlist__chevron"
          class:is-open={menuOpen}
          viewBox="0 0 12 12"
          aria-hidden="true"
        >
          <path
            d="M3 4.5 6 7.5 9 4.5"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linecap="round"
            stroke-linejoin="round"
          ></path>
        </svg>
      </button>

      {#if menuOpen}
        <div class="atlas-watchlist__menu" role="listbox" aria-label="Watchlists">
          {#each Object.values(lists) as list (list.id)}
            <button
              class="atlas-watchlist__menu-item"
              class:is-active={list.id === activeId}
              type="button"
              role="option"
              aria-selected={list.id === activeId}
              onclick={() => switchList(list.id)}
            >
              <span class="atlas-watchlist__menu-title">{list.title}</span>
              {#if list.id === activeId}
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

  <div class="atlas-watchlist__body">
    <div class="atlas-watchlist__rail" hidden></div>

    <div class="atlas-watchlist__main">
      {#if status === "loading"}
        <div class="atlas-watchlist__state">Loading watchlist…</div>
      {:else if status === "error"}
        <div class="atlas-watchlist__state">{error}</div>
      {:else if status === "empty"}
        <div class="atlas-watchlist__state">No watchlists available.</div>
      {:else}
        <div class="atlas-watchlist__columns"><span>Symbol</span></div>

        <div class="atlas-watchlist__rows">
          {#if rows.length === 0}
            <div class="atlas-watchlist__state">This watchlist is empty.</div>
          {:else}
            {#each rows as row}
              {#if row.kind === "section"}
                <button
                  class="atlas-watchlist__section"
                  class:is-collapsed={row.collapsed}
                  type="button"
                  aria-expanded={!row.collapsed}
                  onclick={() => toggleSection(row.title)}
                >
                  <svg class="atlas-watchlist__chevron" viewBox="0 0 12 12" aria-hidden="true">
                    <path
                      d="M3 4.5 6 7.5 9 4.5"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.5"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    ></path>
                  </svg>
                  <span>{row.title}</span>
                </button>
              {:else}
                <button
                  class="atlas-watchlist__row"
                  class:is-selected={row.symbol === activeSymbol}
                  type="button"
                  title={row.resolved?.description || row.symbol}
                  onclick={() => selectSymbol(row.symbol)}
                >
                  {#if row.resolved?.logoUrl && !failedLogos[row.symbol]}
                    <img
                      class="atlas-watchlist__logo"
                      src={row.resolved.logoUrl}
                      alt=""
                      loading="lazy"
                      onerror={() => markLogoFailed(row.symbol)}
                    />
                  {:else}
                    <span class="atlas-watchlist__monogram" aria-hidden="true">
                      {initial(row.resolved?.name ?? row.symbol)}
                    </span>
                  {/if}
                  <span class="atlas-watchlist__name">{row.resolved?.name ?? row.symbol}</span>
                </button>
              {/if}
            {/each}
          {/if}
        </div>
      {/if}
    </div>
  </div>
</div>
