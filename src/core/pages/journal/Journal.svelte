<script lang="ts">
  import { onMount } from "svelte";
  import type { MatchingPolicy, TradePage } from "@atlas/core/lib/journal/types";
  import { JOURNAL_SETTINGS_KEY } from "@atlas/core/lib/journal/protocol";
  import ImportDialog from "./ImportDialog.svelte";
  import JournalExecutions from "./JournalExecutions.svelte";
  import JournalTrades from "./JournalTrades.svelte";
  import { layoutForWidth, type JournalColumnId, type JournalLayout } from "./columns";
  import {
    DEFAULT_SETTINGS,
    parseSettings,
    toTradeQuery,
    type JournalSettings,
    type JournalTab,
  } from "./settings";

  let root: HTMLDivElement;
  let layout = $state<JournalLayout>("compact");
  let status = $state<"loading" | "ready" | "error">("loading");
  let error = $state<string | null>(null);
  let journalName = $state("Journal");
  let policy = $state<MatchingPolicy>("fifo");
  let accounts = $state<{ id: string; accountId: string }[]>([]);
  let settings = $state<JournalSettings>({ ...DEFAULT_SETTINGS });
  let page = $state<TradePage>({
    trades: [],
    totals: { netPnl: 0, count: 0, winRate: 0, avgWin: 0, avgLoss: 0 },
    total: 0,
  });
  let busy = $state(false);
  let importOpen = $state(false);

  const journalApi = () => window.atlasJournal;
  const storageApi = () => window.atlasStorage;

  function accountName(accountId: string): string {
    const separator = accountId.indexOf(":");
    return separator === -1 ? accountId : accountId.slice(separator + 1);
  }

  let accountFilterLabel = $derived.by(() => {
    if (settings.accountIds === null) return "All accounts";
    if (settings.accountIds.length === 0) return "No accounts";
    if (settings.accountIds.length === 1) return accountName(settings.accountIds[0] ?? "");
    return `${settings.accountIds.length} accounts`;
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
        await refreshAll();
      } catch (cause) {
        status = "error";
        error = cause instanceof Error ? cause.message : String(cause);
      }
    })();

    return () => observer?.disconnect();
  });

  async function refreshAll(): Promise<void> {
    const api = journalApi();
    if (!api) return;

    const state = await api.state();
    journalName = state.journal.name;
    policy = state.journal.policy;
    accounts = state.accounts.map((account) => ({ id: account.id, accountId: account.accountId }));

    await reloadTrades();
  }

  async function reloadTrades(): Promise<void> {
    const api = journalApi();
    if (!api) return;

    busy = true;
    try {
      page = await api.listTrades(toTradeQuery($state.snapshot(settings)));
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
    void reloadTrades();
  }

  function toggleAccount(accountId: string): void {
    const current = settings.accountIds ?? accounts.map((account) => account.id);
    const next = current.includes(accountId)
      ? current.filter((id) => id !== accountId)
      : [...current, accountId];

    settings = {
      ...settings,
      accountIds: next.length === 0 || next.length === accounts.length ? null : next,
    };
    void persist();
    void reloadTrades();
  }

  function selectAllAccounts(): void {
    settings = { ...settings, accountIds: null };
    void persist();
    void reloadTrades();
  }

  async function changePolicy(next: MatchingPolicy): Promise<void> {
    const api = journalApi();
    if (!api || next === policy) return;

    policy = next;
    try {
      await api.setMatchingPolicy(next);
      await reloadTrades();
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause);
    }
  }

  function onImported(): void {
    importOpen = false;
    void (async () => {
      try {
        await refreshAll();
      } catch (cause) {
        status = "error";
        error = cause instanceof Error ? cause.message : String(cause);
      }
    })();
  }

  let filterOpen = $state(false);

  function blurFilter(): void {
    // Delayed close so a click inside the menu lands before it disappears.
    setTimeout(() => {
      filterOpen = false;
    }, 120);
  }
</script>

<div class="atlas-page atlas-journal" bind:this={root}>
  <header class="atlas-journal__header">
    <div class="atlas-journal__title">
      <span class="atlas-journal__name">{journalName}</span>
      <span class="atlas-journal__subtitle"
        >{accounts.length} account{accounts.length === 1 ? "" : "s"}</span
      >
    </div>

    <div class="atlas-journal__actions">
      <label class="atlas-journal__policy">
        <span class="atlas-journal__policy-label">Matching</span>
        <select
          value={policy}
          aria-label="Matching policy"
          onchange={(event) => void changePolicy(event.currentTarget.value as MatchingPolicy)}
        >
          <option value="fifo">FIFO</option>
          <option value="lifo">LIFO</option>
          <option value="wavg">Weighted average</option>
        </select>
      </label>

      {#if accounts.length > 1}
        <div class="atlas-journal__filter">
          <button
            class="atlas-journal__filter-button"
            type="button"
            aria-expanded={filterOpen}
            onclick={() => (filterOpen = !filterOpen)}
            onblur={blurFilter}
          >
            {accountFilterLabel}
          </button>
          {#if filterOpen}
            <div class="atlas-journal__filter-menu" role="menu">
              <button class="atlas-journal__filter-all" type="button" onclick={selectAllAccounts}>
                All accounts
              </button>
              {#each accounts as account (account.id)}
                <label class="atlas-journal__filter-option">
                  <input
                    type="checkbox"
                    checked={(settings.accountIds ?? accounts.map((item) => item.id)).includes(
                      account.id,
                    )}
                    onchange={() => toggleAccount(account.id)}
                  />
                  <span>{accountName(account.id)}</span>
                </label>
              {/each}
            </div>
          {/if}
        </div>
      {/if}

      <button class="atlas-journal__import" type="button" onclick={() => (importOpen = true)}>
        Import
      </button>
    </div>
  </header>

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

  {#if status === "error"}
    <div class="atlas-watchlist__state is-empty">
      <span>{error ?? "Could not load the journal."}</span>
      <button class="atlas-watchlist__empty-action" type="button" onclick={() => void refreshAll()}>
        Try again
      </button>
    </div>
  {:else if status === "loading"}
    <div class="atlas-watchlist__state">Loading journal…</div>
  {:else if settings.tab === "trades"}
    <div class="atlas-journal__metrics">
      <div class="atlas-journal__metric">
        <span class="atlas-journal__metric-label">Net P&amp;L</span>
        <span
          class="atlas-journal__metric-value"
          data-tone={page.totals.netPnl === 0 ? "flat" : page.totals.netPnl > 0 ? "up" : "down"}
        >
          {page.totals.netPnl >= 0 ? "+" : ""}{page.totals.netPnl.toFixed(2)}
        </span>
      </div>
      <div class="atlas-journal__metric">
        <span class="atlas-journal__metric-label">Win rate</span>
        <span class="atlas-journal__metric-value">{page.totals.winRate.toFixed(0)}%</span>
      </div>
      <div class="atlas-journal__metric">
        <span class="atlas-journal__metric-label">Trades</span>
        <span class="atlas-journal__metric-value">{page.totals.count}</span>
      </div>
      <div class="atlas-journal__metric">
        <span class="atlas-journal__metric-label">Avg win / loss</span>
        <span class="atlas-journal__metric-value">
          {page.totals.avgWin.toFixed(0)} / {page.totals.avgLoss.toFixed(0)}
        </span>
      </div>
    </div>

    <JournalTrades
      {page}
      {accounts}
      {layout}
      {busy}
      sortColumn={settings.sortColumn}
      sortDescending={settings.sortDescending}
      onSort={sortBy}
      onImport={() => (importOpen = true)}
    />
  {:else}
    <JournalExecutions onChanged={() => void refreshAll()} />
  {/if}

  {#if importOpen}
    <ImportDialog {accounts} onClose={() => (importOpen = false)} {onImported} />
  {/if}
</div>
