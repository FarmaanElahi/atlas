<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { SvelteMap, SvelteSet } from "svelte/reactivity";
  import type { Trade, TradePage, TradeSummary } from "@atlas/core/lib/journal/trade";
  import type { ChartApi } from "@atlas/types/chart";
  import type { BrokerAccount, MatchingPolicy } from "@atlas/core/lib/journal/types";
  import type { CapitalSummary } from "@atlas/core/lib/journal/performance";
  import { JOURNAL_SETTINGS_KEY } from "@atlas/core/lib/journal/protocol";
  import {
    clearChartMarkers,
    focusFillOnChart,
    focusTradeOnChart,
  } from "@atlas/core/lib/journal/chart-focus";
  import CapitalDialog from "./CapitalDialog.svelte";
  import AccountDialog from "./AccountDialog.svelte";
  import ImportDialog from "./ImportDialog.svelte";
  import JournalExecutions from "./JournalExecutions.svelte";
  import JournalCreateDialog from "./JournalCreateDialog.svelte";
  import JournalTrades from "./JournalTrades.svelte";
  import TradeEditor from "./TradeEditor.svelte";
  import { formatMoney, formatSignedMoney, formatSignedPercent, toneOf } from "./format";
  import {
    JOURNAL_COLUMNS,
    columnsFor,
    layoutForWidth,
    type JournalColumnId,
    type JournalLayout,
  } from "./columns";
  import {
    DEFAULT_SETTINGS,
    parseSettings,
    toTradeQuery,
    type JournalPeriod,
    type JournalSettings,
    type JournalTab,
  } from "./settings";

  let root: HTMLDivElement;
  let layout = $state<JournalLayout>("compact");
  let status = $state<"loading" | "ready" | "error">("loading");
  let error = $state<string | null>(null);
  let journalName = $state("Journal");
  let journals = $state<{ id: string; name: string }[]>([]);
  let activeJournalId = $state("");
  let policy = $state<MatchingPolicy>("fifo");
  let switcherOpen = $state(false);
  let createOpen = $state(false);
  let overflowOpen = $state(false);
  let overflowMenu = $state<HTMLDivElement>();
  let accounts = $state<BrokerAccount[]>([]);
  let capitalSummary = $state<CapitalSummary | null>(null);
  let capitalOpen = $state(false);
  let accountOpen = $state(false);
  let accountReturnToCapital = $state(false);
  let executionsRefresh = $state(0);
  let performanceSequence = 0;
  let settings = $state<JournalSettings>({ ...DEFAULT_SETTINGS });
  let page = $state<TradePage>({
    trades: [],
    totals: { netPnl: 0, unrealizedPnl: 0, count: 0, winRate: 0, avgWin: 0, avgLoss: 0, totalR: 0 },
    total: 0,
  });
  let busy = $state(false);
  let editorOpen = $state(false);
  let editing = $state<Trade | null>(null);
  let importOpen = $state(false);
  let chartNote = $state<string | null>(null);
  let executionOpen = $state(false);
  let columnsOpen = $state(false);

  const POLICIES: { key: MatchingPolicy; label: string }[] = [
    { key: "fifo", label: "FIFO" },
    { key: "lifo", label: "LIFO" },
    { key: "wavg", label: "Weighted average" },
  ];

  function policyLabel(key: MatchingPolicy): string {
    return POLICIES.find((item) => item.key === key)?.label ?? key.toUpperCase();
  }

  /** What the table shows right now: the saved choice, or the width's default. */
  let visibleColumns = $derived(
    settings.visibleColumns ?? columnsFor(layout).map((column) => column.id),
  );

  function toggleColumn(id: JournalColumnId): void {
    if (id === "symbol") return;

    const chosen = visibleColumns.includes(id)
      ? visibleColumns.filter((column) => column !== id)
      : [...visibleColumns, id];

    settings = {
      ...settings,
      visibleColumns: JOURNAL_COLUMNS.filter((column) => chosen.includes(column.id)).map(
        (column) => column.id,
      ),
      // A hidden column cannot show its sort arrow, so sorting falls back.
      sortColumn: settings.sortColumn === id ? null : settings.sortColumn,
    };
    void persist();
  }

  const PERIODS: { key: JournalPeriod; label: string }[] = [
    { key: "1w", label: "1W" },
    { key: "1m", label: "1M" },
    { key: "3m", label: "3M" },
    { key: "6m", label: "6M" },
    { key: "1y", label: "1Y" },
    { key: "ytd", label: "YTD" },
    { key: "all", label: "All" },
  ];

  function periodStart(key: JournalPeriod, now = Date.now()): number | null {
    if (key === "all") return null;
    const date = new Date(now);
    if (key === "ytd") return Date.UTC(date.getUTCFullYear(), 0, 1);
    const days =
      key === "1w" ? 7 : key === "1m" ? 30 : key === "3m" ? 90 : key === "6m" ? 180 : 365;
    return now - days * 24 * 60 * 60 * 1000;
  }

  let visibleTrades = $derived.by(() => {
    const start = periodStart(settings.period);
    if (start === null) return page.trades;
    return page.trades.filter((summary) => summary.openedAt >= start);
  });

  let metrics = $derived.by(() => {
    const closed = visibleTrades.filter((summary) => summary.status !== "open");
    const wins = closed.filter((summary) => summary.status === "win").length;
    const realized = visibleTrades.reduce((total, summary) => total + summary.netPnl, 0);
    const unrealized = visibleTrades.reduce((total, summary) => total + (markOf(summary) ?? 0), 0);
    const anyMark = visibleTrades.some(
      (summary) => summary.status === "open" && markOf(summary) !== null,
    );

    return {
      realized: Math.round(realized * 100) / 100,
      unrealized: anyMark ? Math.round(unrealized * 100) / 100 : null,
      winRate: closed.length > 0 ? (wins / closed.length) * 100 : 0,
      count: visibleTrades.length,
      open: visibleTrades.filter((summary) => summary.status === "open").length,
    };
  });

  function markOf(summary: TradeSummary): number | null {
    const price = prices.get(priceKey(summary.trade.symbol));
    if (price === undefined) return null;
    const sign = summary.trade.direction === "long" ? 1 : -1;
    return Math.round((price - summary.avgEntryPrice) * summary.openQuantity * sign * 100) / 100;
  }

  function setPeriod(period: JournalPeriod): void {
    settings = { ...settings, period };
    void persist();
    void refreshPerformance();
  }

  function openCapital(): void {
    overflowOpen = false;
    capitalOpen = true;
  }

  function openAccountDialog(returnToCapital = false): void {
    overflowOpen = false;
    capitalOpen = false;
    accountReturnToCapital = returnToCapital;
    accountOpen = true;
  }

  async function onAccountSaved(): Promise<void> {
    accountOpen = false;
    await refresh();
    if (accountReturnToCapital) {
      accountReturnToCapital = false;
      capitalOpen = true;
    }
  }

  const journalApi = () => window.atlasJournal;

  async function refreshPerformance(): Promise<void> {
    const api = journalApi();
    if (!api) return;

    const sequence = ++performanceSequence;
    try {
      const summary = await api.performance({
        since: periodStart(settings.period),
        now: Date.now(),
      });
      if (sequence === performanceSequence) capitalSummary = summary;
    } catch (cause) {
      // The trade table is still usable if performance cannot be computed.
      console.warn("[atlas:journal] Could not load capital performance", cause);
    }
  }

  async function chartTarget(
    trade: Trade,
  ): Promise<{ chart: ChartApi; hostSymbol: string } | null> {
    chartNote = null;

    const chart = window.__atlas_tv?.activeChart?.();
    if (!chart) {
      chartNote = "No active chart to mark.";
      return null;
    }

    const resolved = await window.atlasPlatformSymbols?.resolve(trade.symbol);
    if (!resolved) {
      chartNote = `${trade.symbol.tradingSymbol} is not available on this chart.`;
      return null;
    }

    return { chart, hostSymbol: resolved.hostSymbol };
  }

  async function focusTrade(trade: Trade): Promise<void> {
    const target = await chartTarget(trade);
    if (!target) return;

    try {
      const result = await focusTradeOnChart(trade, target);
      if (result === "unsupported") chartNote = "This chart cannot draw execution markers.";
    } catch (cause) {
      console.warn("[atlas:journal] Could not mark the trade", cause);
      chartNote = "Could not mark the trade on the chart.";
    }
  }

  async function focusFill(trade: Trade, fillId: string): Promise<void> {
    const target = await chartTarget(trade);
    if (!target) return;

    try {
      const result = await focusFillOnChart(trade, fillId, target);
      if (result === "unsupported") chartNote = "This chart cannot draw execution markers.";
    } catch (cause) {
      console.warn("[atlas:journal] Could not mark the fill", cause);
      chartNote = "Could not mark the fill on the chart.";
    }
  }
  const storageApi = () => window.atlasStorage;

  // Live marks for open positions, keyed by platform symbol.
  const prices = new SvelteMap<string, number>();
  const quotes = new SvelteMap<string, () => void>();
  const resolving = new SvelteSet<string>();
  // A symbol the host cannot resolve must not be retried by the effect loop.
  const unavailable = new SvelteSet<string>();

  function priceKey(symbol: { exchange: string; tradingSymbol: string }): string {
    return `${symbol.exchange}:${symbol.tradingSymbol}`;
  }

  $effect(() => {
    const wanted = new Set(
      page.trades.filter((t) => t.status === "open").map((t) => priceKey(t.trade.symbol)),
    );

    for (const key of wanted) {
      if (quotes.has(key) || resolving.has(key) || unavailable.has(key)) continue;
      resolving.add(key);
      void subscribeQuote(key);
    }

    for (const [key, off] of quotes) {
      if (wanted.has(key)) continue;
      off();
      quotes.delete(key);
    }
  });

  async function subscribeQuote(key: string): Promise<void> {
    const platform = window.atlasPlatformSymbols;
    const feed = window.atlasQuotes;
    const summary = page.trades.find((t) => priceKey(t.trade.symbol) === key);

    if (!platform || !feed || !summary) {
      resolving.delete(key);
      unavailable.add(key);
      return;
    }

    try {
      const resolved = await platform.resolve(summary.trade.symbol);
      if (!resolved) {
        unavailable.add(key);
        return;
      }

      const off = feed.subscribe(resolved.hostSymbol, (quote) => {
        const price = quote.v?.lp;
        if (typeof price === "number" && price > 0) prices.set(key, price);
      });
      quotes.set(key, off);
    } catch {
      // A symbol the host cannot quote stays unmarked, and is not retried.
      unavailable.add(key);
    } finally {
      resolving.delete(key);
    }
  }

  onDestroy(() => {
    for (const off of quotes.values()) off();
    quotes.clear();
  });

  onMount(() => {
    // The page lives in the chart iframe, but this component runs in the
    // top-level realm. Use the iframe's observer so it sees the iframe element.
    const ViewResizeObserver = root.ownerDocument.defaultView?.ResizeObserver;
    const observer = ViewResizeObserver
      ? new ViewResizeObserver((entries) => {
          layout = layoutForWidth(entries[0]?.contentRect.width ?? 0);
        })
      : null;
    observer?.observe(root);

    const api = journalApi();
    if (!api) {
      status = "error";
      error = "Journal API is not available.";
      return () => observer?.disconnect();
    }

    void (async () => {
      try {
        const stored = await storageApi()?.get<unknown>(JOURNAL_SETTINGS_KEY);
        settings = parseSettings(stored);
        await refresh();
      } catch (cause) {
        status = "error";
        error = cause instanceof Error ? cause.message : String(cause);
      }
    })();

    const document = root.ownerDocument;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!overflowOpen || !target || overflowMenu?.contains(target)) return;
      if (root.querySelector(".atlas-watchlist__overflow-button")?.contains(target)) return;
      overflowOpen = false;
      executionOpen = false;
      columnsOpen = false;
    };
    document.addEventListener("pointerdown", onPointerDown);

    const onRestored = () => void refresh();
    window.addEventListener("atlas:backup:restored", onRestored);

    return () => {
      observer?.disconnect();
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("atlas:backup:restored", onRestored);
      clearChartMarkers();
    };
  });

  async function refresh(): Promise<void> {
    const api = journalApi();
    if (!api) return;

    busy = true;
    try {
      const state = await api.state();
      journalName = state.journal.name;
      activeJournalId = state.journal.id;
      policy = state.journal.policy;
      journals = state.journals.map((journal) => ({ id: journal.id, name: journal.name }));
      accounts = state.accounts;
      page = await api.listTrades(toTradeQuery($state.snapshot(settings)));
      await refreshPerformance();
      status = "ready";
      error = null;
    } catch (cause) {
      status = "error";
      error = cause instanceof Error ? cause.message : String(cause);
    } finally {
      busy = false;
    }
  }

  async function persist(): Promise<void> {
    // `$state` values are proxies; the bridge needs a structured-cloneable value.
    await storageApi()?.set(JOURNAL_SETTINGS_KEY, $state.snapshot(settings));
  }

  function activateTab(tab: JournalTab): void {
    settings = { ...settings, tab };
    void persist();
  }

  function sortBy(column: JournalColumnId): void {
    const same = settings.sortColumn === column;
    settings = {
      ...settings,
      sortColumn: column,
      sortDescending: same ? !settings.sortDescending : true,
    };
    void persist();
    void refresh();
  }

  function openNew(): void {
    editing = null;
    editorOpen = true;
  }

  function openEdit(trade: Trade): void {
    editing = trade;
    editorOpen = true;
  }

  function onSaved(): void {
    editorOpen = false;
    editing = null;
    void refresh();
  }

  function choosePolicy(next: MatchingPolicy): void {
    overflowOpen = false;
    executionOpen = false;
    void changePolicy(next);
  }

  async function changePolicy(next: MatchingPolicy): Promise<void> {
    const api = journalApi();
    if (!api || next === policy) return;

    policy = next;
    try {
      await api.setPolicy(next);
      await refresh();
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause);
    }
  }

  async function switchJournal(id: string): Promise<void> {
    const api = journalApi();
    if (!api || id === activeJournalId) {
      switcherOpen = false;
      return;
    }

    try {
      await api.setActiveJournal(id);
      switcherOpen = false;
      await refresh();
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause);
    }
  }

  async function createJournal(name: string): Promise<void> {
    const api = journalApi();
    if (!api) throw new Error("Journal API is not available.");

    await api.createJournal(name);
    switcherOpen = false;
    await refresh();
  }

  function onImported(): void {
    importOpen = false;
    executionsRefresh += 1;
    void refresh();
  }

  function onImportCommitted(): void {
    executionsRefresh += 1;
    void refresh();
  }
</script>

<div class="atlas-page atlas-journal" bind:this={root}>
  <header class="atlas-journal__header">
    <div class="atlas-journal__switcher">
      <button
        class="atlas-journal__switcher-button"
        type="button"
        aria-expanded={switcherOpen}
        onclick={() => (switcherOpen = !switcherOpen)}
      >
        <span class="atlas-journal__name">{journalName}</span>
        <span class="atlas-journal__switcher-caret" aria-hidden="true">▾</span>
      </button>

      {#if switcherOpen}
        <div class="atlas-journal__switcher-menu" role="menu">
          {#each journals as journal (journal.id)}
            <button
              class="atlas-journal__switcher-item"
              class:is-active={journal.id === activeJournalId}
              type="button"
              onclick={() => void switchJournal(journal.id)}
            >
              {journal.name}
            </button>
          {/each}
        </div>
      {/if}
    </div>

    <div class="atlas-watchlist__header-actions">
      <button
        class="atlas-watchlist__header-action"
        type="button"
        title="Capital ledger"
        aria-label="Capital ledger"
        onclick={openCapital}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path
            d="M2.5 4.5h9a2 2 0 0 1 2 2v5a1 1 0 0 1-1 1h-9a2 2 0 0 1-2-2v-7a1 1 0 0 1 1-1h8"
            fill="none"
            stroke="currentColor"
            stroke-width="1.2"
            stroke-linecap="round"
            stroke-linejoin="round"
          ></path>
          <path
            d="M9.5 8.25h4v2.5h-4a1.25 1.25 0 0 1 0-2.5Z"
            fill="none"
            stroke="currentColor"
            stroke-width="1.2"
            stroke-linejoin="round"
          ></path>
        </svg>
      </button>

      <button
        class="atlas-watchlist__header-action"
        type="button"
        title="New trade"
        aria-label="New trade"
        onclick={openNew}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path
            d="M8 3v10M3 8h10"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linecap="round"
          ></path>
        </svg>
      </button>

      <div class="atlas-watchlist__overflow">
        <button
          class="atlas-watchlist__header-action atlas-watchlist__overflow-button"
          type="button"
          title="More journal actions"
          aria-label="More journal actions"
          aria-haspopup="menu"
          aria-expanded={overflowOpen}
          onclick={() => {
            overflowOpen = !overflowOpen;
            executionOpen = false;
            columnsOpen = false;
          }}
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <circle cx="3.2" cy="8" r="1.25" fill="currentColor"></circle>
            <circle cx="8" cy="8" r="1.25" fill="currentColor"></circle>
            <circle cx="12.8" cy="8" r="1.25" fill="currentColor"></circle>
          </svg>
        </button>

        {#if overflowOpen}
          <div
            class="atlas-watchlist__menu atlas-watchlist__overflow-menu"
            role="menu"
            aria-label="Journal actions"
            bind:this={overflowMenu}
          >
            <button
              class="atlas-watchlist__menu-item atlas-watchlist__overflow-item"
              type="button"
              role="menuitem"
              onclick={() => {
                overflowOpen = false;
                createOpen = true;
              }}
            >
              New journal
            </button>
            <button
              class="atlas-watchlist__menu-item atlas-watchlist__overflow-item"
              type="button"
              role="menuitem"
              onclick={() => openAccountDialog()}
            >
              New account
            </button>
            <button
              class="atlas-watchlist__menu-item atlas-watchlist__overflow-item"
              type="button"
              role="menuitem"
              onclick={openCapital}
            >
              Capital ledger
            </button>
            <button
              class="atlas-watchlist__menu-item atlas-watchlist__overflow-item"
              type="button"
              role="menuitem"
              onclick={() => {
                overflowOpen = false;
                importOpen = true;
              }}
            >
              Import tradebook
            </button>
            <div class="atlas-watchlist__menu-divider"></div>
            <button
              class="atlas-watchlist__menu-item atlas-watchlist__overflow-item"
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={executionOpen}
              onclick={() => {
                executionOpen = !executionOpen;
                columnsOpen = false;
              }}
            >
              <span class="atlas-watchlist__menu-title">Execution</span>
              <span class="atlas-journal__submenu-value">
                {policyLabel(policy)}
                <span
                  class="atlas-journal__submenu-caret"
                  class:is-open={executionOpen}
                  aria-hidden="true">▾</span
                >
              </span>
            </button>
            {#if executionOpen}
              <div class="atlas-journal__submenu" role="group" aria-label="Execution matching">
                {#each POLICIES as item (item.key)}
                  <button
                    class="atlas-watchlist__menu-item atlas-journal__submenu-item"
                    class:is-active={policy === item.key}
                    type="button"
                    role="menuitemradio"
                    aria-checked={policy === item.key}
                    onclick={() => choosePolicy(item.key)}
                  >
                    <span class="atlas-watchlist__menu-title">{item.label}</span>
                    {#if policy === item.key}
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
            <button
              class="atlas-watchlist__menu-item atlas-watchlist__overflow-item"
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={columnsOpen}
              onclick={() => {
                columnsOpen = !columnsOpen;
                executionOpen = false;
              }}
            >
              <span class="atlas-watchlist__menu-title">Columns</span>
              <span class="atlas-journal__submenu-value">
                {visibleColumns.length}/{JOURNAL_COLUMNS.length}
                <span
                  class="atlas-journal__submenu-caret"
                  class:is-open={columnsOpen}
                  aria-hidden="true">▾</span
                >
              </span>
            </button>
            {#if columnsOpen}
              <div class="atlas-journal__submenu" role="group" aria-label="Visible columns">
                {#each JOURNAL_COLUMNS as column (column.id)}
                  <button
                    class="atlas-watchlist__menu-item atlas-journal__submenu-item"
                    class:is-active={visibleColumns.includes(column.id)}
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={visibleColumns.includes(column.id)}
                    disabled={column.id === "symbol"}
                    title={column.id === "symbol" ? "The symbol always shows" : undefined}
                    onclick={() => toggleColumn(column.id)}
                  >
                    <span class="atlas-watchlist__menu-title">{column.label}</span>
                    {#if visibleColumns.includes(column.id)}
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
            <div class="atlas-watchlist__menu-divider"></div>
            <button
              class="atlas-watchlist__menu-item atlas-watchlist__overflow-item"
              type="button"
              role="menuitemcheckbox"
              aria-checked={settings.selectMode}
              onclick={() => {
                settings = { ...settings, selectMode: !settings.selectMode };
                void persist();
              }}
            >
              {settings.selectMode ? "✓ " : ""}Select trades
            </button>
          </div>
        {/if}
      </div>
      <nav class="atlas-journal__tabs" aria-label="Journal views">
        <button
          class="atlas-journal__tab"
          class:is-active={settings.tab === "trades"}
          type="button"
          onclick={() => activateTab("trades")}
        >
          Trades
        </button>
        <button
          class="atlas-journal__tab"
          class:is-active={settings.tab === "executions"}
          type="button"
          onclick={() => activateTab("executions")}
        >
          Executions
        </button>
      </nav>
    </div>
  </header>

  {#if chartNote}
    <div class="atlas-journal__notice">{chartNote}</div>
  {/if}

  {#if status === "error"}
    <div class="atlas-watchlist__state is-empty">
      <span>{error ?? "Could not load the journal."}</span>
      <button class="atlas-watchlist__empty-action" type="button" onclick={() => void refresh()}>
        Try again
      </button>
    </div>
  {:else if status === "loading"}
    <div class="atlas-watchlist__state">Loading journal…</div>
  {:else if settings.tab === "trades"}
    <div class="atlas-journal__periods" role="tablist" aria-label="Period">
      {#each PERIODS as item (item.key)}
        <button
          class="atlas-journal__period"
          class:is-active={settings.period === item.key}
          type="button"
          role="tab"
          aria-selected={settings.period === item.key}
          onclick={() => setPeriod(item.key)}
        >
          {item.label}
        </button>
      {/each}
    </div>

    <div class="atlas-journal__performance">
      {#if capitalSummary?.hasCapital}
        <button
          class="atlas-journal__portfolio"
          type="button"
          title="Open the capital ledger"
          onclick={openCapital}
        >
          <span class="atlas-journal__metric-label">Portfolio</span>
          <span class="atlas-journal__portfolio-value">
            {formatMoney(capitalSummary.allTime.currentCapital)}
          </span>
          <span class="atlas-journal__portfolio-sub">
            NAV {capitalSummary.period.endingNav.toFixed(1)}
          </span>
        </button>

        <div class="atlas-journal__metric">
          <span class="atlas-journal__metric-label">NAV return</span>
          <span
            class="atlas-journal__metric-value"
            data-tone={toneOf(capitalSummary.period.returnPct)}
          >
            {formatSignedPercent(capitalSummary.period.returnPct)}
          </span>
        </div>
        <div class="atlas-journal__metric">
          <span class="atlas-journal__metric-label">XIRR</span>
          <span
            class="atlas-journal__metric-value"
            data-tone={capitalSummary.period.xirrPct === null
              ? "flat"
              : toneOf(capitalSummary.period.xirrPct)}
          >
            {capitalSummary.period.xirrPct === null
              ? "—"
              : formatSignedPercent(capitalSummary.period.xirrPct)}
          </span>
        </div>
        <div class="atlas-journal__metric">
          <span class="atlas-journal__metric-label">Net P&amp;L</span>
          <span
            class="atlas-journal__metric-value"
            data-tone={toneOf(capitalSummary.period.netPnl)}
          >
            {formatSignedMoney(capitalSummary.period.netPnl)}
          </span>
        </div>
        <div class="atlas-journal__metric">
          <span class="atlas-journal__metric-label">Max DD</span>
          <span class="atlas-journal__metric-value atlas-journal__metric-value--drawdown">
            {capitalSummary.period.drawdownPct > 0
              ? `-${capitalSummary.period.drawdownPct.toFixed(1)}%`
              : "0.0%"}
          </span>
        </div>
      {:else}
        <button
          class="atlas-journal__portfolio is-empty"
          type="button"
          title="Open the capital ledger"
          onclick={openCapital}
        >
          <span class="atlas-journal__metric-label">Portfolio</span>
          <span class="atlas-journal__portfolio-value">Set capital</span>
        </button>
        <span class="atlas-journal__performance-hint">
          Add a starting balance to measure NAV return around deposits and withdrawals.
        </span>
      {/if}
    </div>

    <div class="atlas-journal__metrics">
      <div class="atlas-journal__metric">
        <span class="atlas-journal__metric-label">Realised</span>
        <span
          class="atlas-journal__metric-value"
          data-tone={metrics.realized === 0 ? "flat" : metrics.realized > 0 ? "up" : "down"}
        >
          {metrics.realized >= 0 ? "+" : ""}{metrics.realized.toFixed(2)}
        </span>
      </div>
      <div class="atlas-journal__metric">
        <span class="atlas-journal__metric-label">Unrealised</span>
        <span
          class="atlas-journal__metric-value"
          data-tone={metrics.unrealized === null
            ? "flat"
            : metrics.unrealized > 0
              ? "up"
              : metrics.unrealized < 0
                ? "down"
                : "flat"}
        >
          {metrics.unrealized === null
            ? "—"
            : `${metrics.unrealized > 0 ? "+" : ""}${metrics.unrealized.toFixed(2)}`}
        </span>
      </div>

      <div class="atlas-journal__metric">
        <span class="atlas-journal__metric-label">Win rate</span>
        <span class="atlas-journal__metric-value">{metrics.winRate.toFixed(0)}%</span>
      </div>
      <div class="atlas-journal__metric">
        <span class="atlas-journal__metric-label">Trades</span>
        <span class="atlas-journal__metric-value">{metrics.count}</span>
      </div>
    </div>

    <JournalTrades
      page={{
        trades: visibleTrades,
        totals: page.totals,
        total: visibleTrades.length,
      }}
      {layout}
      {busy}
      sortColumn={settings.sortColumn}
      sortDescending={settings.sortDescending}
      visibleColumns={settings.visibleColumns}
      selectable={settings.selectMode}
      tradeMetrics={capitalSummary?.tradeMetrics ?? {}}
      onSort={sortBy}
      onNew={openNew}
      onEdit={openEdit}
      onFocusTrade={focusTrade}
      onFocusFill={focusFill}
      onReload={refresh}
    />
  {:else}
    {#key `${activeJournalId}:${executionsRefresh}`}
      <JournalExecutions
        {accounts}
        onChanged={() => void refresh()}
        onImport={() => (importOpen = true)}
        onAddAccount={() => openAccountDialog()}
      />
    {/key}
  {/if}

  {#if createOpen}
    <JournalCreateDialog onSave={createJournal} onClose={() => (createOpen = false)} />
  {/if}

  {#if editorOpen}
    <TradeEditor
      trade={editing}
      onClose={() => {
        editorOpen = false;
        editing = null;
      }}
      {onSaved}
    />
  {/if}

  {#if importOpen}
    <ImportDialog
      {accounts}
      onClose={() => (importOpen = false)}
      onCommitted={onImportCommitted}
      {onImported}
      onAddAccount={() => {
        importOpen = false;
        openAccountDialog(false);
      }}
    />
  {/if}

  {#if capitalOpen}
    <CapitalDialog
      {accounts}
      onClose={() => (capitalOpen = false)}
      onChanged={refresh}
      onAddAccount={() => openAccountDialog(true)}
    />
  {/if}

  {#if accountOpen}
    <AccountDialog
      onClose={() => {
        accountOpen = false;
        accountReturnToCapital = false;
      }}
      onSaved={onAccountSaved}
    />
  {/if}
</div>
