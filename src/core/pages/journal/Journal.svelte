<script lang="ts">
  import { onMount } from "svelte";
  import type { Trade, TradePage } from "@atlas/core/lib/journal/trade";
  import { JOURNAL_SETTINGS_KEY } from "@atlas/core/lib/journal/protocol";
  import ImportDialog from "./ImportDialog.svelte";
  import JournalExecutions from "./JournalExecutions.svelte";
  import JournalTrades from "./JournalTrades.svelte";
  import TradeEditor from "./TradeEditor.svelte";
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
  let journals = $state<{ id: string; name: string }[]>([]);
  let activeJournalId = $state("");
  let switcherOpen = $state(false);
  let newJournalName = $state("");
  let accounts = $state<{ id: string; accountId: string }[]>([]);
  let settings = $state<JournalSettings>({ ...DEFAULT_SETTINGS });
  let page = $state<TradePage>({
    trades: [],
    totals: { netPnl: 0, count: 0, winRate: 0, avgWin: 0, avgLoss: 0, totalR: 0 },
    total: 0,
  });
  let busy = $state(false);
  let editorOpen = $state(false);
  let editing = $state<Trade | null>(null);
  let importOpen = $state(false);

  const journalApi = () => window.atlasJournal;
  const storageApi = () => window.atlasStorage;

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

    return () => observer?.disconnect();
  });

  async function refresh(): Promise<void> {
    const api = journalApi();
    if (!api) return;

    busy = true;
    try {
      const state = await api.state();
      journalName = state.journal.name;
      activeJournalId = state.journal.id;
      journals = state.journals.map((journal) => ({ id: journal.id, name: journal.name }));
      accounts = state.accounts.map((account) => ({
        id: account.id,
        accountId: account.accountId,
      }));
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

  async function createJournal(): Promise<void> {
    const api = journalApi();
    const name = newJournalName.trim();
    if (!api || name === "") return;

    try {
      await api.createJournal(name);
      newJournalName = "";
      switcherOpen = false;
      await refresh();
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause);
    }
  }

  function onImported(): void {
    importOpen = false;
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

          <div class="atlas-journal__switcher-create">
            <input
              class="atlas-journal__switcher-input"
              type="text"
              placeholder="New journal"
              spellcheck="false"
              autocomplete="off"
              value={newJournalName}
              oninput={(event) => (newJournalName = event.currentTarget.value)}
              onkeydown={(event) => {
                if (event.key === "Enter") void createJournal();
              }}
            />
            <button
              class="atlas-journal__switcher-add"
              type="button"
              disabled={newJournalName.trim() === ""}
              onclick={() => void createJournal()}
            >
              Add
            </button>
          </div>
        </div>
      {/if}
    </div>

    <div class="atlas-watchlist__header-actions">
      {#if settings.tab === "executions"}
        <button class="atlas-journal__import" type="button" onclick={() => (importOpen = true)}>
          Import
        </button>
      {:else}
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
      {/if}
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
      <button class="atlas-watchlist__empty-action" type="button" onclick={() => void refresh()}>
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
      {layout}
      {busy}
      sortColumn={settings.sortColumn}
      sortDescending={settings.sortDescending}
      onSort={sortBy}
      onNew={openNew}
      onEdit={openEdit}
    />
  {:else}
    <JournalExecutions onChanged={() => void refresh()} />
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
    <ImportDialog {accounts} onClose={() => (importOpen = false)} {onImported} />
  {/if}
</div>
