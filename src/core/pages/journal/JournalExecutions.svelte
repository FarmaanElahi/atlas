<script lang="ts">
  import { onMount } from "svelte";
  import { SvelteMap } from "svelte/reactivity";
  import type { Execution, ImportRecord } from "@atlas/core/lib/journal/types";
  import { accountLabel } from "./columns";
  import { formatPrice, formatTimestamp } from "./format";

  interface Props {
    onChanged: () => void;
    onImport: () => void;
  }

  let { onChanged, onImport }: Props = $props();

  let executions = $state<Execution[]>([]);
  let imports = $state<ImportRecord[]>([]);
  let loading = $state(true);
  let error = $state<string | null>(null);
  let pendingClear = $state<string | null>(null);
  let clearing = $state(false);

  const journalApi = () => window.atlasJournal;

  let grouped = $derived.by(() => {
    const groups = new SvelteMap<string, Execution[]>();
    for (const execution of executions) {
      const list = groups.get(execution.accountId);
      if (list) list.push(execution);
      else groups.set(execution.accountId, [execution]);
    }
    return [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0]));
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

  async function clearAccount(accountId: string): Promise<void> {
    const api = journalApi();
    if (!api) return;

    clearing = true;
    try {
      await api.clearAccount(accountId);
      pendingClear = null;
      await load();
      onChanged();
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause);
    } finally {
      clearing = false;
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
  {:else if executions.length === 0}
    <div class="atlas-watchlist__state is-empty">
      <span>No imported executions.</span>
      <button class="atlas-watchlist__empty-action" type="button" onclick={onImport}>
        Import a tradebook
      </button>
    </div>
  {:else}
    {#each grouped as [accountId, rows] (accountId)}
      <section class="atlas-journal__account">
        <header class="atlas-journal__account-head">
          <span class="atlas-journal__account-name">{accountLabel(accountId)}</span>
          <span class="atlas-journal__account-count">{rows.length} fills</span>

          {#if pendingClear === accountId}
            <span class="atlas-journal__confirm">
              <button
                class="atlas-journal__danger"
                type="button"
                disabled={clearing}
                onclick={() => void clearAccount(accountId)}
              >
                {clearing ? "Clearing…" : "Confirm clear"}
              </button>
              <button
                class="atlas-journal__link"
                type="button"
                onclick={() => (pendingClear = null)}
              >
                Cancel
              </button>
            </span>
          {:else}
            <button
              class="atlas-journal__link"
              type="button"
              onclick={() => (pendingClear = accountId)}
            >
              Clear
            </button>
          {/if}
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
