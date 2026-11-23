<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { Button } from "@ui-sdk/svelte/button";
  import {
    CalendarDay,
    CalendarGrid,
    CalendarHeading,
    CalendarNext,
    CalendarPrevious,
    CalendarWeekday,
    CalendarWeekdays,
    CalendarWeeks,
    DatePicker,
    DatePickerContent,
    type DatePickerValue,
  } from "@ui-sdk/svelte/date-picker";
  import { Field, FieldLabel, FieldError } from "@ui-sdk/svelte/field";
  import { Meter, MeterIndicator, MeterTrack } from "@ui-sdk/svelte/meter";
  import { Progress, ProgressIndicator, ProgressTrack } from "@ui-sdk/svelte/progress";
  import {
    Menu,
    MenuCheckboxItem,
    MenuContent,
    MenuGroup,
    MenuGroupLabel,
    MenuItem,
    MenuItemIndicator,
    MenuRadioGroup,
    MenuRadioItem,
    MenuSeparator,
    MenuSub,
    MenuSubContent,
    MenuSubTrigger,
    MenuTrigger,
  } from "@ui-sdk/svelte/menu";
  import {
    SegmentedControl,
    SegmentedControlIndicator,
    SegmentedControlItem,
  } from "@ui-sdk/svelte/segmented-control";
  import { Tabs, TabsList, TabsTab } from "@ui-sdk/svelte/tabs";
  import { Toast, ToastRegion, ToastTitle, toast } from "@ui-sdk/svelte/toast";
  import { Switch, SwitchThumb } from "@ui-sdk/svelte/switch";
  import { TimeInput } from "@ui-sdk/svelte/time-input";
  import { SvelteMap, SvelteSet } from "svelte/reactivity";
  import type { Trade, TradePage, TradeSummary } from "@atlas/core/lib/journal/trade";
  import { isTradeInRange, markToMarket } from "@atlas/core/lib/journal/trade";
  import type { ChartApi } from "@atlas/types/chart";
  import type { BrokerAccount, MatchingPolicy } from "@atlas/core/lib/journal/types";
  import type { CapitalSummary } from "@atlas/core/lib/journal/performance";
  import { JOURNAL_SETTINGS_KEY } from "@atlas/core/lib/journal/protocol";
  import {
    clearChartMarkers,
    focusFillsOnChart,
    focusTradeOnChart,
  } from "@atlas/core/lib/journal/chart-focus";
  import CapitalDialog from "./CapitalDialog.svelte";
  import AccountDialog from "./AccountDialog.svelte";
  import ImportDialog from "./ImportDialog.svelte";
  import JournalExecutions from "./JournalExecutions.svelte";
  import JournalCreateDialog from "./JournalCreateDialog.svelte";
  import JournalTrades from "./JournalTrades.svelte";
  import TradeEditor from "./TradeEditor.svelte";
  import {
    formatMoney,
    formatSignedMoney,
    formatSignedPercent,
    toIstInputValue,
    toneOf,
  } from "./format";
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
    periodRange,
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
  let createOpen = $state(false);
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

  $effect(() => {
    if (chartNote) toast(chartNote);
  });
  let customOpen = $state(false);
  let customValue = $state<DatePickerValue>(null);
  let customFromTime = $state<string | null>("00:00");
  let customToTime = $state<string | null>("23:59");
  let customError = $state<string | null>(null);
  let rangeAnchor = $state<HTMLSpanElement>();
  const today = toIstInputValue(Date.now());
  const todayDate = today.slice(0, 10);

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

  function currentRange(now = Date.now()) {
    return periodRange(settings.period, settings.customFrom, settings.customTo, now);
  }

  let visibleTrades = $derived.by(() => {
    const range = currentRange();
    return page.trades.filter((summary) => isTradeInRange(summary, range.since, range.until));
  });

  let openPositions = $derived(page.trades.filter((summary) => summary.status === "open").length);

  let unrealised = $derived.by(() => {
    const total = page.trades.reduce((sum, summary) => sum + (markOf(summary) ?? 0), 0);
    const anyMark = page.trades.some(
      (summary) => summary.status === "open" && markOf(summary) !== null,
    );
    return anyMark ? Math.round(total * 100) / 100 : null;
  });

  function markOf(summary: TradeSummary): number | null {
    const price = prices.get(priceKey(summary.trade.symbol));
    if (price === undefined) return null;
    return markToMarket(summary, price);
  }

  function inputValue(value: string, endOfDay: boolean): string {
    return value.length === 10 ? `${value}T${endOfDay ? "23:59" : "00:00"}` : value;
  }

  function setPeriod(period: JournalPeriod): void {
    settings = { ...settings, period };
    customOpen = false;
    customError = null;
    void persist();
    void refreshPerformance();
  }

  function prepareCustomRange(): void {
    customError = null;

    let from: string;
    let to: string;
    if (settings.period === "custom") {
      from = inputValue(settings.customFrom, false);
      to = inputValue(settings.customTo, true);
    } else {
      const range =
        settings.period === "all"
          ? periodRange("custom", "", "", Date.now())
          : periodRange(settings.period, "", "", Date.now());
      from = toIstInputValue(range.since ?? Date.now());
      to = toIstInputValue(range.until);
    }

    customValue = [from.slice(0, 10), to.slice(0, 10)];
    customFromTime = from.slice(11, 16) || "00:00";
    customToTime = to.slice(11, 16) || "23:59";
  }

  function customRangeLabel(): string {
    const from = settings.customFrom.replace("T", " ");
    const to = settings.customTo.replace("T", " ");
    return `${from} – ${to}`;
  }

  function applyRange(): void {
    if (!Array.isArray(customValue)) {
      customError = "Choose both dates.";
      return;
    }

    const [fromDate, toDate] = customValue;
    if (!fromDate || !toDate) {
      customError = "Choose both dates.";
      return;
    }

    const from = `${fromDate}T${customFromTime ?? "00:00"}`;
    const to = `${toDate}T${customToTime ?? "23:59"}`;
    if (from > to) {
      customError = "From must be on or before To.";
      return;
    }

    settings = {
      ...settings,
      period: "custom",
      customFrom: from,
      customTo: to,
    };
    customOpen = false;
    customError = null;
    void persist();
    void refreshPerformance();
  }

  function openCapital(): void {
    capitalOpen = true;
  }

  function openAccountDialog(returnToCapital = false): void {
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
      const now = Date.now();
      const range = periodRange(settings.period, settings.customFrom, settings.customTo, now);
      const summary = await api.performance({
        since: range.since,
        until: range.until,
        now,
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

  async function focusFills(trade: Trade, fillIds: string[]): Promise<void> {
    const target = await chartTarget(trade);
    if (!target) return;

    try {
      const result = await focusFillsOnChart(trade, fillIds, target);
      if (result === "unsupported") chartNote = "This chart cannot draw execution markers.";
    } catch (cause) {
      console.warn("[atlas:journal] Could not mark the order leg", cause);
      chartNote = "Could not mark the order leg on the chart.";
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

    const onRestored = () => void refresh();
    window.addEventListener("atlas:backup:restored", onRestored);

    return () => {
      observer?.disconnect();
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

  function money(value: number): string {
    return settings.privacy ? "***" : formatMoney(value);
  }

  function signedMoney(value: number): string {
    return settings.privacy ? "***" : formatSignedMoney(value);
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
    if (!api || id === activeJournalId) return;

    try {
      await api.setActiveJournal(id);
      await refresh();
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause);
    }
  }

  async function createJournal(name: string): Promise<void> {
    const api = journalApi();
    if (!api) throw new Error("Journal API is not available.");

    await api.createJournal(name);
    await refresh();
  }

  function onOverflowAction(value: string): void {
    if (value === "new-journal") createOpen = true;
    else if (value === "new-account") openAccountDialog();
    else if (value === "capital") openCapital();
    else if (value === "import") importOpen = true;
  }

  function onOverflowChecked(checked: boolean, details: { value: unknown }): void {
    const value = String(details.value);
    if (value.startsWith("column:")) {
      toggleColumn(value.slice(7) as JournalColumnId);
    } else if (value === "select") {
      settings = { ...settings, selectMode: checked };
      void persist();
    } else if (value === "privacy") {
      settings = { ...settings, privacy: checked };
      void persist();
    }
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
      <Menu
        onAction={(value) => {
          if (value === "new-journal") createOpen = true;
        }}
      >
        <MenuTrigger class="atlas-journal__switcher-button">
          <span class="atlas-journal__name">{journalName}</span>
          <span class="atlas-journal__switcher-caret" aria-hidden="true">▾</span>
        </MenuTrigger>
        <MenuContent align="start" class="atlas-journal__switcher-menu">
          <MenuRadioGroup
            value={activeJournalId}
            onValueChange={(value) => void switchJournal(String(value))}
          >
            {#each journals as journal (journal.id)}
              <MenuRadioItem value={journal.id}>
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
                </MenuItemIndicator>{journal.name}</MenuRadioItem
              >
            {/each}
          </MenuRadioGroup>
          <MenuSeparator />
          <MenuItem value="new-journal">New journal…</MenuItem>
        </MenuContent>
      </Menu>
    </div>

    <div class="atlas-watchlist__header-actions">
      <Button
        class="atlas-watchlist__header-action"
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
      </Button>

      <Button
        class="atlas-watchlist__header-action"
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
      </Button>

      <Menu onAction={onOverflowAction} onCheckedChange={onOverflowChecked}>
        <MenuTrigger
          class="atlas-watchlist__header-action atlas-watchlist__overflow-button"
          title="More journal actions"
          aria-label="More journal actions"
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <circle cx="3.2" cy="8" r="1.25" fill="currentColor"></circle>
            <circle cx="8" cy="8" r="1.25" fill="currentColor"></circle>
            <circle cx="12.8" cy="8" r="1.25" fill="currentColor"></circle>
          </svg>
        </MenuTrigger>

        <MenuContent align="end">
          <MenuItem value="new-journal">New journal</MenuItem>
          <MenuItem value="new-account">New account</MenuItem>
          <MenuItem value="capital">Capital ledger</MenuItem>
          <MenuItem value="import">Import tradebook</MenuItem>
          <MenuSeparator />
          <MenuSub>
            <MenuSubTrigger>
              Execution
              <span class="atlas-journal__submenu-value">
                {policyLabel(policy)}
                <span class="atlas-journal__submenu-caret" aria-hidden="true">›</span>
              </span>
            </MenuSubTrigger>
            <MenuSubContent>
              <MenuRadioGroup
                value={policy}
                onValueChange={(value) => void changePolicy(String(value) as MatchingPolicy)}
              >
                {#each POLICIES as item (item.key)}
                  <MenuRadioItem value={item.key}>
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
                    {item.label}
                  </MenuRadioItem>
                {/each}
              </MenuRadioGroup>
            </MenuSubContent>
          </MenuSub>
          <MenuSub>
            <MenuSubTrigger>
              Columns
              <span class="atlas-journal__submenu-value">
                {visibleColumns.length}/{JOURNAL_COLUMNS.length}
                <span class="atlas-journal__submenu-caret" aria-hidden="true">›</span>
              </span>
            </MenuSubTrigger>
            <MenuSubContent>
              <MenuGroup>
                <MenuGroupLabel>Visible columns</MenuGroupLabel>
                {#each JOURNAL_COLUMNS as column (column.id)}
                  <MenuCheckboxItem
                    value={`column:${column.id}`}
                    checked={visibleColumns.includes(column.id)}
                    disabled={column.id === "symbol"}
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
            </MenuSubContent>
          </MenuSub>
          <MenuSeparator />
          <MenuCheckboxItem value="select" checked={settings.selectMode}>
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
            Select trades
          </MenuCheckboxItem>
          <MenuCheckboxItem value="privacy" checked={settings.privacy}>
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
            Privacy mode
          </MenuCheckboxItem>
        </MenuContent>
      </Menu>

      <Tabs value={settings.tab} onValueChange={(value) => activateTab(value as JournalTab)}>
        <TabsList class="atlas-journal__tabs" aria-label="Journal views">
          <TabsTab value="trades">Trades</TabsTab>
          <TabsTab value="executions">Executions</TabsTab>
        </TabsList>
      </Tabs>
    </div>
  </header>

  {#if status === "error"}
    <div class="atlas-watchlist__state is-empty">
      <span>{error ?? "Could not load the journal."}</span>
      <Button class="atlas-watchlist__empty-action" onclick={() => void refresh()}>
        Try again
      </Button>
    </div>
  {:else if status === "loading"}
    <div class="atlas-watchlist__state">
      <Progress aria-label="Loading journal">
        <ProgressTrack><ProgressIndicator /></ProgressTrack>
      </Progress>
      <span>Loading journal…</span>
    </div>
  {:else if settings.tab === "trades"}
    <div class="atlas-journal__periodbar">
      <SegmentedControl
        aria-label="Period"
        value={settings.period === "custom" ? null : settings.period}
        onValueChange={(value) => {
          if (value) setPeriod(value as JournalPeriod);
        }}
      >
        <SegmentedControlIndicator />
        {#each PERIODS as item (item.key)}
          <SegmentedControlItem value={item.key}>{item.label}</SegmentedControlItem>
        {/each}
      </SegmentedControl>

      <DatePicker
        class="atlas-journal__range-picker"
        bind:open={customOpen}
        bind:value={customValue}
        mode="range"
        locale="en-IN"
        weekStartsOn={1}
        max={todayDate}
        today={todayDate}
        closeOnSelect={false}
      >
        <span class="atlas-journal__range-anchor" bind:this={rangeAnchor}>
          <Button
            class="atlas-journal__range"
            data-active={settings.period === "custom" ? "" : undefined}
            aria-haspopup="dialog"
            aria-expanded={customOpen}
            title={settings.period === "custom"
              ? `Custom range ${customRangeLabel()}`
              : "Select a custom time range"}
            onclick={() => {
              prepareCustomRange();
              customOpen = true;
            }}
          >
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <rect
                x="2"
                y="3.5"
                width="12"
                height="10.5"
                rx="1.5"
                fill="none"
                stroke="currentColor"
                stroke-width="1.2"
              ></rect>
              <path
                d="M2 6.75h12M5.5 2.25v2.5M10.5 2.25v2.5"
                fill="none"
                stroke="currentColor"
                stroke-width="1.2"
                stroke-linecap="round"
              ></path>
            </svg>
            <span>{settings.period === "custom" ? "Custom" : "Range"}</span>
          </Button>
        </span>

        <DatePickerContent anchor={rangeAnchor} align="start" class="atlas-journal__custom-range">
          <div class="atlas-journal__calendar-nav">
            <CalendarPrevious aria-label="Previous month">
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path
                  d="M9.5 3.5 5 8l4.5 4.5"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                ></path>
              </svg>
            </CalendarPrevious>
            <CalendarHeading />
            <CalendarNext aria-label="Next month">
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path
                  d="M6.5 3.5 11 8l-4.5 4.5"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                ></path>
              </svg>
            </CalendarNext>
          </div>

          <CalendarGrid>
            <CalendarWeekdays>
              {#snippet children(index)}
                <CalendarWeekday {index} />
              {/snippet}
            </CalendarWeekdays>
            <CalendarWeeks>
              {#snippet children(cell)}
                <CalendarDay value={cell.date} />
              {/snippet}
            </CalendarWeeks>
          </CalendarGrid>

          <div class="atlas-journal__custom-times">
            <Field>
              <FieldLabel>From time</FieldLabel>
              <TimeInput hourCycle={24} bind:value={customFromTime} />
            </Field>
            <Field>
              <FieldLabel>To time</FieldLabel>
              <TimeInput hourCycle={24} bind:value={customToTime} />
            </Field>
          </div>

          <div class="atlas-journal__custom-actions">
            {#if settings.period === "custom"}
              <Button onclick={() => setPeriod("all")}>Clear</Button>
            {/if}
            <Button onclick={() => (customOpen = false)}>Cancel</Button>
            <Button data-variant="solid" onclick={applyRange}>Apply range</Button>
          </div>
          {#if customError}
            <FieldError match>{customError}</FieldError>
          {/if}
        </DatePickerContent>
      </DatePicker>
    </div>

    <div class="atlas-journal__performance">
      {#if capitalSummary?.hasCapital}
        <div class="atlas-journal__stat">
          <div class="atlas-journal__stat-head">
            <span class="atlas-journal__stat-label">Gross P&amp;L (Trades)</span>
            <span
              class="atlas-journal__stat-badge"
              data-tone={toneOf(capitalSummary.period.grossReturnPct)}
              title="Gross P&L over starting capital"
            >
              {formatSignedPercent(capitalSummary.period.grossReturnPct)}
            </span>
          </div>
          <span
            class="atlas-journal__stat-value"
            data-tone={toneOf(capitalSummary.period.grossPnl)}
          >
            {signedMoney(capitalSummary.period.grossPnl)}
          </span>
          <span class="atlas-journal__stat-sub">
            {capitalSummary.period.carriedForwardPnl === 0
              ? "Pure trade executions"
              : `Incl. ${settings.privacy ? "***" : formatSignedMoney(capitalSummary.period.carriedForwardPnl)} CF`}
          </span>
        </div>

        <div class="atlas-journal__stat">
          <div class="atlas-journal__stat-head">
            <span class="atlas-journal__stat-label">Net P&amp;L (Post-Fees)</span>
            <span
              class="atlas-journal__stat-badge"
              data-tone={toneOf(capitalSummary.period.returnPct)}
              title="NAV time-weighted return"
            >
              {formatSignedPercent(capitalSummary.period.returnPct)}
            </span>
          </div>
          <span class="atlas-journal__stat-value" data-tone={toneOf(capitalSummary.period.netPnl)}>
            {signedMoney(capitalSummary.period.netPnl)}
          </span>
          <span class="atlas-journal__stat-sub">
            {capitalSummary.period.charges > 0
              ? `Incl. -${settings.privacy ? "***" : formatMoney(capitalSummary.period.charges)} charges`
              : "True TWR unitization"}
          </span>
        </div>

        <button
          class="atlas-journal__stat is-primary"
          type="button"
          title="Open the capital ledger"
          onclick={openCapital}
        >
          <span class="atlas-journal__stat-label">Total Portfolio Capital</span>
          <span class="atlas-journal__stat-value">
            {money(capitalSummary.allTime.currentCapital)}
          </span>
          <span class="atlas-journal__stat-sub">Unified all accounts</span>
        </button>

        <div class="atlas-journal__stat">
          <span class="atlas-journal__stat-label">Win Rate</span>
          <span class="atlas-journal__stat-value">
            {capitalSummary.period.winRate.toFixed(1)}%
          </span>
          <Meter
            class="atlas-journal__meter"
            value={capitalSummary.period.winRate}
            aria-label="Win rate"
          >
            <MeterTrack><MeterIndicator /></MeterTrack>
          </Meter>
          <span class="atlas-journal__stat-sub">
            ({capitalSummary.period.winningTrades}/{capitalSummary.period.closedTrades} closed)
          </span>
        </div>

        <div class="atlas-journal__stat">
          <span class="atlas-journal__stat-label">Max Drawdown</span>
          <span class="atlas-journal__stat-value is-drawdown">
            {capitalSummary.period.drawdownPct > 0
              ? `-${capitalSummary.period.drawdownPct.toFixed(1)}%`
              : "0.0%"}
          </span>
          <Meter
            class="atlas-journal__meter"
            value={Math.max(0, capitalSummary.period.drawdownPct)}
            aria-label="Max drawdown"
          >
            <MeterTrack><MeterIndicator /></MeterTrack>
          </Meter>
          <span class="atlas-journal__stat-sub">
            Open: {openPositions} position{openPositions === 1 ? "" : "s"}
          </span>
        </div>

        <div class="atlas-journal__performance-note">
          <span>NAV {capitalSummary.period.endingNav.toFixed(1)}</span>
          <span>
            XIRR {capitalSummary.period.xirrPct === null
              ? "—"
              : formatSignedPercent(capitalSummary.period.xirrPct)}
          </span>
          <span>
            Unrealised {unrealised === null ? "—" : signedMoney(unrealised)}
          </span>
          <label class="atlas-journal__privacy">
            <span>Hide values</span>
            <Switch
              checked={settings.privacy}
              onCheckedChange={(checked) => {
                settings = { ...settings, privacy: checked };
                void persist();
              }}
            >
              <SwitchThumb />
            </Switch>
          </label>
        </div>
      {:else}
        <button
          class="atlas-journal__stat is-primary is-empty"
          type="button"
          title="Open the capital ledger"
          onclick={openCapital}
        >
          <span class="atlas-journal__stat-label">Total Portfolio Capital</span>
          <span class="atlas-journal__stat-value">Set capital</span>
          <span class="atlas-journal__stat-sub">
            Add a starting balance to measure NAV return
          </span>
        </button>
      {/if}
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
      privacy={settings.privacy}
      tradeMetrics={capitalSummary?.tradeMetrics ?? {}}
      onSort={sortBy}
      onNew={openNew}
      onEdit={openEdit}
      onFocusTrade={focusTrade}
      onFocusFills={focusFills}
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
      privacy={settings.privacy}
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

<ToastRegion>
  <Toast>
    <ToastTitle />
  </Toast>
</ToastRegion>
