<script lang="ts">
  import { onMount } from "svelte";
  import type { IpoRange } from "@atlas/core/lib/ipo/protocol";
  import { IPO_RANGES } from "@atlas/core/lib/ipo/protocol";
  import type { IpoRow as IpoRowData, IpoState } from "@atlas/core/lib/ipo/types";
  import type { PlatformSymbol } from "@atlas/core/lib/earnings/types";
  import IpoRow from "./IpoRow.svelte";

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
    rows: [],
    fetchedAt: null,
    error: null,
  });
  let apiAvailable = $state(true);
  let toast = $state<string | null>(null);
  let toastTimer: ReturnType<typeof setTimeout> | undefined;

  let refreshTitle = $derived(viewState.status === "loading" ? "Refreshing IPOs…" : "Refresh IPOs");

  onMount(() => {
    const api = window.atlasIpo;
    if (!api) {
      apiAvailable = false;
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

    return () => {
      unsubscribe();
      if (toastTimer) clearTimeout(toastTimer);
    };
  });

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
  <header class="atlas-watchlist__header atlas-ipo__header">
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
  </header>

  <div class="atlas-watchlist__main atlas-ipo__main">
    <div class="atlas-watchlist__columns atlas-ipo__columns" role="row">
      <span class="atlas-watchlist__column">Symbol</span>
      <span class="atlas-watchlist__column is-right">Listed</span>
      <span class="atlas-watchlist__column is-right">Last</span>
      <span class="atlas-watchlist__column is-right">Chg%</span>
      <span class="atlas-watchlist__column is-right" title="Change since IPO offer price"
        >Since IPO</span
      >
      <span class="atlas-watchlist__column is-right" title="Issue size (₹ crore)">Issue</span>
    </div>

    <div class="atlas-watchlist__rows atlas-ipo__rows" aria-label="Listed IPOs">
      {#if viewState.status === "loading" && viewState.rows.length === 0}
        <div class="atlas-watchlist__state">Loading IPOs…</div>
      {:else if !apiAvailable || (viewState.status === "error" && viewState.rows.length === 0)}
        <div class="atlas-watchlist__state is-empty">
          <span>{viewState.error || "Could not load IPOs."}</span>
          <button
            class="atlas-watchlist__empty-action"
            type="button"
            onclick={() => void refresh()}
          >
            Try again
          </button>
        </div>
      {:else if viewState.rows.length === 0}
        <div class="atlas-watchlist__state is-empty">
          <span>No listed IPOs in this range.</span>
        </div>
      {:else}
        {#each viewState.rows as row (row.key)}
          <IpoRow {row} onSelect={(next) => void selectRow(next)} />
        {/each}
      {/if}
    </div>
  </div>

  <footer class="atlas-ipo__footer">
    <span>
      {viewState.status === "loading" && viewState.rows.length === 0
        ? "Loading…"
        : `${viewState.rows.length.toLocaleString("en-IN")} ${viewState.rows.length === 1 ? "IPO" : "IPOs"}`}
    </span>
  </footer>

  {#if toast}
    <div class="atlas-earnings__toast" role="status">{toast}</div>
  {/if}
</div>
