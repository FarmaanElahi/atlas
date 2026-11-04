<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { SvelteSet } from "svelte/reactivity";
  import {
    earningsRelativeDay,
    formatEarningsDate,
    groupEarningsByDay,
  } from "@atlas/core/lib/earnings/calendar";
  import type {
    EarningsEvent,
    EarningsState,
    PlatformSymbol,
  } from "@atlas/core/lib/earnings/types";
  import { normalizeHalalSymbol } from "@atlas/core/lib/halal/parser";
  import type { HalalStockResult } from "@atlas/core/lib/halal/types";
  import EarningsHeader from "./EarningsHeader.svelte";
  import EarningsTable from "./EarningsTable.svelte";
  import type { EarningsSectionView, EarningsViewStatus } from "./types";

  let root: HTMLDivElement;
  let filterInput = $state<HTMLInputElement>();
  let viewState = $state<EarningsState>({
    status: "starting",
    market: "NSE",
    events: [],
    fetchedAt: null,
    stale: false,
    loading: false,
    error: null,
  });
  let apiAvailable = $state(true);
  let query = $state("");
  let menuOpen = $state(false);
  let layout = $state<"full" | "compact" | "tiny">("full");
  let selected = $state<PlatformSymbol | null>(null);
  let toast = $state<string | null>(null);
  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  let chartCleanup: (() => void) | null = null;

  const collapsed = new SvelteSet<string>();
  const knownDates = new SvelteSet<string>();

  let filteredEvents = $derived.by(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return viewState.events;

    return viewState.events.filter(
      (event) =>
        event.tradingSymbol.toLowerCase().includes(needle) ||
        event.company.toLowerCase().includes(needle),
    );
  });

  let halalStatuses = $state<Record<string, HalalStockResult>>({});
  let halalSymbolsKey = $derived.by(() => {
    const unique: Record<string, true> = {};
    for (const event of viewState.events) {
      const symbol = normalizeHalalSymbol(event.tradingSymbol);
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

    let active = true;
    void api
      .check(key.split("\0"))
      .then((results) => {
        if (!active) return;
        halalStatuses = Object.fromEntries(results.map((result) => [result.symbol, result]));
      })
      .catch((error: unknown) => {
        if (active) console.warn("[atlas:halal] earnings status lookup failed", error);
      });

    return () => {
      active = false;
    };
  });

  let sections = $derived.by((): EarningsSectionView[] => {
    const groups = groupEarningsByDay(filteredEvents).sort((a, b) => {
      const rank = sectionRank(a.dateKey) - sectionRank(b.dateKey);
      if (rank !== 0) return rank;
      return a.dateKey.localeCompare(b.dateKey);
    });

    return groups.map((group) => ({
      dateKey: group.dateKey,
      title: sectionTitle(group.dateKey),
      events: group.events,
      collapsed: query.trim() ? false : collapsed.has(group.dateKey),
    }));
  });

  let status = $derived.by((): EarningsViewStatus => {
    if (!apiAvailable) return "error";
    if (viewState.events.length === 0) {
      if (viewState.loading || viewState.status === "starting") return "loading";
      if (viewState.error || viewState.status === "unavailable") return "error";
      return "empty";
    }
    return filteredEvents.length ? "ready" : "empty";
  });

  let errorText = $derived(
    apiAvailable
      ? (viewState.error ?? "Could not load the earnings calendar.")
      : "Earnings API is not available.",
  );

  $effect(() => {
    for (const section of sections) {
      if (knownDates.has(section.dateKey)) continue;
      knownDates.add(section.dateKey);
      if (!earningsRelativeDay(section.dateKey)) collapsed.add(section.dateKey);
    }
  });

  onMount(() => {
    const api = window.atlasEarnings;
    if (!api) {
      apiAvailable = false;
      return;
    }

    const unsubscribe = api.subscribe((next) => {
      viewState = next;
    });

    void syncSelectionFromChart();

    try {
      const chart = window.__atlas_tv?.activeChart?.();
      if (chart?.onSymbolChanged) {
        const subscription = chart.onSymbolChanged();
        if (subscription?.subscribe) {
          const onSymbolChanged = () => {
            void syncSelectionFromChart();
          };
          subscription.subscribe(null, onSymbolChanged);
          chartCleanup = () => {
            try {
              subscription.unsubscribe?.(null, onSymbolChanged);
            } catch (error) {
              console.warn("[atlas:earnings] Could not unsubscribe from chart symbols", error);
            }
          };
        }
      }
    } catch (error) {
      console.warn("[atlas:earnings] Could not subscribe to chart symbols", error);
    }

    const document = root.ownerDocument;
    const overflow = root.querySelector(".atlas-watchlist__overflow");
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (menuOpen && target && !overflow?.contains(target)) menuOpen = false;
    };
    const onKeydown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;

      if (menuOpen) {
        menuOpen = false;
        root.querySelector<HTMLButtonElement>(".atlas-watchlist__overflow-button")?.focus();
        return;
      }

      if (document.activeElement === filterInput && query) {
        query = "";
      }
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeydown);

    // The page lives in the chart iframe, but this component runs in the
    // top-level realm. Use the iframe's observer so it sees the iframe element.
    const ViewResizeObserver = root.ownerDocument.defaultView?.ResizeObserver;
    const observer = ViewResizeObserver
      ? new ViewResizeObserver((entries) => {
          const width = entries[0]?.contentRect.width ?? 0;
          layout = width < 250 ? "tiny" : width < 320 ? "compact" : "full";
        })
      : null;
    observer?.observe(root);

    return () => {
      observer?.disconnect();
      unsubscribe();
      chartCleanup?.();
      if (toastTimer) clearTimeout(toastTimer);
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeydown);
    };
  });

  async function refresh(): Promise<void> {
    const api = window.atlasEarnings;
    if (!api) {
      apiAvailable = false;
      return;
    }

    await api.refresh({ force: true });
  }

  async function syncSelectionFromChart(): Promise<void> {
    const current = window.__atlas_tv?.activeChart?.()?.symbol?.();
    const platformSymbols = window.atlasPlatformSymbols;
    if (!current || !platformSymbols) {
      selected = null;
      return;
    }

    selected = await platformSymbols.toPlatform(current);
  }

  async function selectEvent(event: EarningsEvent): Promise<void> {
    const platform: PlatformSymbol = {
      exchange: event.exchange,
      tradingSymbol: event.tradingSymbol,
    };
    selected = platform;

    const platformSymbols = window.atlasPlatformSymbols;
    if (!platformSymbols) {
      showToast(`Could not open ${event.tradingSymbol} on this chart.`);
      await syncSelectionFromChart();
      return;
    }

    const resolved = await platformSymbols.resolve(platform);
    if (!resolved) {
      showToast(`Could not open ${event.tradingSymbol} on this chart.`);
      await syncSelectionFromChart();
      return;
    }

    try {
      const chart = window.__atlas_tv?.activeChart?.();
      if (!chart?.setSymbol) throw new Error("Chart is not available.");
      await chart.setSymbol(resolved.hostSymbol);
    } catch (error) {
      console.warn("[atlas:earnings] Could not set the chart symbol", error);
      showToast(`Could not open ${event.tradingSymbol} on this chart.`);
      await syncSelectionFromChart();
    }
  }

  function toggleSection(dateKey: string): void {
    if (collapsed.has(dateKey)) collapsed.delete(dateKey);
    else collapsed.add(dateKey);
  }

  function expandAll(): void {
    for (const section of sections) collapsed.delete(section.dateKey);
  }

  function collapseAll(): void {
    for (const section of sections) collapsed.add(section.dateKey);
  }

  function clearFilter(): void {
    query = "";
    filterInput?.focus();
  }

  function sectionRank(dateKey: string): number {
    const relative = earningsRelativeDay(dateKey);
    if (relative === "Today") return 0;
    if (relative === "Yesterday") return 1;
    if (relative === "Tomorrow") return 2;
    return 3;
  }

  function sectionTitle(dateKey: string): string {
    const relative = earningsRelativeDay(dateKey);
    const formatted = formatEarningsDate(dateKey);
    return relative ? `${relative} · ${formatted}` : formatted;
  }

  function showToast(message: string): void {
    toast = message;
    if (toastTimer) clearTimeout(toastTimer);

    // One-shot dismissal for a transient chart-linking failure.
    toastTimer = setTimeout(() => {
      toast = null;
      toastTimer = undefined;
    }, 3500);
  }

  onDestroy(() => {
    if (toastTimer) clearTimeout(toastTimer);
  });
</script>

<div class="atlas-page atlas-earnings" data-layout={layout} bind:this={root}>
  <EarningsHeader
    loading={viewState.loading || viewState.status === "starting"}
    fetchedAt={viewState.fetchedAt}
    {menuOpen}
    onToggleMenu={() => (menuOpen = !menuOpen)}
    onRefresh={() => void refresh()}
    onExpandAll={expandAll}
    onCollapseAll={collapseAll}
    onCloseMenu={(restoreFocus) => {
      menuOpen = false;
      if (restoreFocus) {
        root.querySelector<HTMLButtonElement>(".atlas-watchlist__overflow-button")?.focus();
      }
    }}
  />

  <div class="atlas-earnings__filter">
    <svg class="atlas-earnings__filter-icon" viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" stroke-width="1.3"></circle>
      <path
        d="m10.5 10.5 3 3"
        fill="none"
        stroke="currentColor"
        stroke-width="1.3"
        stroke-linecap="round"
      ></path>
    </svg>
    <input
      bind:this={filterInput}
      class="atlas-earnings__filter-input"
      type="text"
      placeholder="Filter by symbol or company"
      spellcheck="false"
      autocomplete="off"
      aria-label="Filter earnings"
      value={query}
      oninput={(event) => (query = event.currentTarget.value)}
    />
    {#if query}
      <button
        class="atlas-earnings__filter-clear"
        type="button"
        aria-label="Clear earnings filter"
        title="Clear filter"
        onclick={clearFilter}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path
            d="m4 4 8 8M12 4l-8 8"
            fill="none"
            stroke="currentColor"
            stroke-width="1.4"
            stroke-linecap="round"
          ></path>
        </svg>
      </button>
    {/if}
  </div>

  <EarningsTable
    {status}
    error={errorText}
    {query}
    {sections}
    {selected}
    {halalStatuses}
    onToggleSection={toggleSection}
    onSelectEvent={(event) => void selectEvent(event)}
    onRetry={() => void refresh()}
    onClearFilter={clearFilter}
  />

  {#if toast}
    <div class="atlas-earnings__toast" role="status">{toast}</div>
  {/if}
</div>
