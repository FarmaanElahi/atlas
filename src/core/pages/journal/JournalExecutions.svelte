<script lang="ts">
  import { onMount } from "svelte";
  import { SvelteMap } from "svelte/reactivity";
  import type { BrokerAccount, Execution, ImportRecord } from "@atlas/core/lib/journal/types";
  import { brokerName } from "@atlas/core/lib/journal/brokers";
  import { formatPrice, formatTimestamp } from "./format";

  interface Props {
    accounts: BrokerAccount[];
    onChanged: () => void;
    onImport: () => void;
    onAddAccount: () => void;
  }

  let { accounts, onChanged, onImport, onAddAccount }: Props = $props();

  let executions = $state<Execution[]>([]);
  let imports = $state<ImportRecord[]>([]);
  let loading = $state(true);
  let error = $state<string | null>(null);
  let actionError = $state<string | null>(null);
  let pendingDelete = $state<string | null>(null);
  let deleting = $state(false);

  const journalApi = () => window.atlasJournal;

  let grouped = $derived.by(() => {
    const groups = new SvelteMap<string, Execution[]>();
    for (const execution of executions) {
      const list = groups.get(execution.accountId);
      if (list) list.push(execution);
      else groups.set(execution.accountId, [execution]);
    }
    return groups;
  });

  let orphans = $derived.by(() => {
    const known = new Set(accounts.map((account) => account.id));
    return [...grouped.entries()].filter(([accountId]) => !known.has(accountId));
  });

  onMount(() => {
    void load();
  });

  async function load(): Promise<void> {
    const api = journalApi();
    if (!api) {
      error = "Journal API is not available.";
      loading = false;
      return;
    }

    loading = true;
    try {
      const [nextExecutions, nextImports] = await Promise.all([
        api.listExecutions(),
        api.listImports(),
      ]);
      executions = nextExecutions;
      imports = nextImports;
      error = null;
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause);
    } finally {
      loading = false;
    }
  }

  function rowsOf(accountId: string): Execution[] {
    return grouped.get(accountId) ?? [];
  }

  async function removeAccount(accountId: string): Promise<void> {
    const api = journalApi();
    if (!api) return;

    deleting = true;
    actionError = null;
    try {
      await api.deleteAccount(accountId);
      pendingDelete = null;
      await load();
      onChanged();
    } catch (cause) {
      actionError = cause instanceof Error ? cause.message : String(cause);
    } finally {
      deleting = false;
    }
  }
</script>

<div class="atlas-journal__executions">
  {#if error}
    <div class="atlas-watchlist__state is-empty">
      <span>{error}</span>
      <button class="atlas-watchlist__empty-action" type="button" onclick={() => void load()}>
        Try again
      </button>
    </div>
  {:else if loading}
    <div class="atlas-watchlist__state">Loading executions…</div>
  {:else if accounts.length === 0 && executions.length === 0}
    <div class="atlas-watchlist__state is-empty">
      <span>No broker accounts yet.</span>
      <button class="atlas-watchlist__empty-action" type="button" onclick={onAddAccount}>
        Add an account
      </button>
    </div>
  {:else}
    {#if actionError}
      <p class="atlas-journal__dialog-error" role="alert">{actionError}</p>
    {/if}

    {#each accounts as account (account.id)}
      <section class="atlas-journal__account">
        <header class="atlas-journal__account-head">
          <span class="atlas-journal__account-name">{account.label}</span>
          <span class="atlas-journal__account-count">
            {brokerName(account.broker)} · {account.accountId} · {rowsOf(account.id).length} fills
          </span>

          {#if pendingDelete === account.id}
            <span class="atlas-journal__confirm">
              <button
                class="atlas-journal__danger"
                type="button"
                disabled={deleting}
                onclick={() => void removeAccount(account.id)}
              >
                {deleting ? "Removing…" : "Confirm remove"}
              </button>
              <button
                class="atlas-journal__link"
                type="button"
                onclick={() => (pendingDelete = null)}
              >
                Cancel
              </button>
            </span>
          {:else}
            <button
              class="atlas-journal__link"
              type="button"
              onclick={() => {
                pendingDelete = account.id;
                actionError = null;
              }}
            >
              Remove
            </button>
          {/if}
        </header>

        {#if rowsOf(account.id).length === 0}
          <span class="atlas-journal__execution-empty">No fills yet.</span>
        {:else}
          <div class="atlas-journal__execution-rows">
            {#each rowsOf(account.id) as execution (execution.id)}
              <div class="atlas-journal__execution" title={`#${execution.brokerTradeId}`}>
                <span class="atlas-journal__execution-symbol">{execution.symbol.tradingSymbol}</span
                >
                <span class="atlas-journal__execution-side" data-side={execution.side}>
                  {execution.side === "buy" ? "Buy" : "Sell"}
                </span>
                <span class="atlas-journal__execution-value">{execution.quantity}</span>
                <span class="atlas-journal__execution-value">{formatPrice(execution.price)}</span>
                <span class="atlas-journal__execution-time"
                  >{formatTimestamp(execution.executedAt)}</span
                >
              </div>
            {/each}
          </div>
        {/if}
      </section>
    {/each}

    {#each orphans as [accountId, rows] (accountId)}
      <section class="atlas-journal__account">
        <header class="atlas-journal__account-head">
          <span class="atlas-journal__account-name">Unknown account</span>
          <span class="atlas-journal__account-count">{accountId} · {rows.length} fills</span>
        </header>
        <div class="atlas-journal__execution-rows">
          {#each rows as execution (execution.id)}
            <div class="atlas-journal__execution" title={`#${execution.brokerTradeId}`}>
              <span class="atlas-journal__execution-symbol">{execution.symbol.tradingSymbol}</span>
              <span class="atlas-journal__execution-side" data-side={execution.side}>
                {execution.side === "buy" ? "Buy" : "Sell"}
              </span>
              <span class="atlas-journal__execution-value">{execution.quantity}</span>
              <span class="atlas-journal__execution-value">{formatPrice(execution.price)}</span>
              <span class="atlas-journal__execution-time"
                >{formatTimestamp(execution.executedAt)}</span
              >
            </div>
          {/each}
        </div>
      </section>
    {/each}

    <div class="atlas-journal__execution-actions">
      <button class="atlas-journal__link" type="button" onclick={onAddAccount}>
        Add account
      </button>
      <button class="atlas-journal__link" type="button" onclick={onImport}>
        Import tradebook
      </button>
    </div>
  {/if}

  {#if imports.length > 0}
    <section class="atlas-journal__imports">
      <h2 class="atlas-journal__imports-title">Imports</h2>
      {#each imports as record (record.id)}
        <div class="atlas-journal__import-row">
          <span class="atlas-journal__import-file">{record.fileName}</span>
          <span class="atlas-journal__import-time">{formatTimestamp(record.importedAt)}</span>
          <span class="atlas-journal__import-count">
            {record.inserted} new · {record.duplicates} dup
          </span>
          {#if record.errors.length > 0}
            <span class="atlas-journal__import-errors">{record.errors.length} errors</span>
          {/if}
        </div>
      {/each}
    </section>
  {/if}
</div>
