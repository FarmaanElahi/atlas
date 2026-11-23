<script lang="ts">
  import { onMount } from "svelte";
  import {
    AlertDialog,
    AlertDialogBackdrop,
    AlertDialogClose,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogTitle,
  } from "@ui-sdk/svelte/alert-dialog";
  import { Button } from "@ui-sdk/svelte/button";
  import { Toolbar, ToolbarButton } from "@ui-sdk/svelte/toolbar";
  import { FieldError } from "@ui-sdk/svelte/field";
  import {
    Timeline,
    TimelineConnector,
    TimelineDescription,
    TimelineItem,
    TimelineMarker,
    TimelineTime,
    TimelineTitle,
  } from "@ui-sdk/svelte/timeline";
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
    if (!api) throw new Error("Journal API is not available.");

    actionError = null;
    try {
      await api.deleteAccount(accountId);
      pendingDelete = null;
      await load();
      onChanged();
    } catch (cause) {
      actionError = cause instanceof Error ? cause.message : String(cause);
      // Keep the alert dialog open so the error is readable.
      throw cause;
    }
  }
</script>

{#snippet executionTimeline(rows: Execution[], label: string)}
  <Timeline class="atlas-journal__timeline" aria-label={`${label} executions`}>
    {#each [...rows].sort((left, right) => left.executedAt - right.executedAt) as execution (execution.id)}
      <TimelineItem class="atlas-journal__timeline-item">
        <TimelineMarker class="atlas-journal__timeline-marker" />
        <TimelineConnector class="atlas-journal__timeline-connector" />
        <TimelineTitle class="atlas-journal__timeline-title">
          {execution.symbol.tradingSymbol} · {execution.side === "buy" ? "Buy" : "Sell"}
          {execution.quantity}
        </TimelineTitle>
        <TimelineTime
          class="atlas-journal__timeline-time"
          datetime={new Date(execution.executedAt).toISOString()}
        >
          {formatTimestamp(execution.executedAt)}
        </TimelineTime>
        <TimelineDescription class="atlas-journal__timeline-description">
          {formatPrice(execution.price)} · #{execution.brokerTradeId}
        </TimelineDescription>
      </TimelineItem>
    {/each}
  </Timeline>
{/snippet}

<div class="atlas-journal__executions">
  {#if error}
    <div class="atlas-watchlist__state is-empty">
      <span>{error}</span>
      <Button onclick={() => void load()}>Try again</Button>
    </div>
  {:else if loading}
    <div class="atlas-watchlist__state">Loading executions…</div>
  {:else if accounts.length === 0 && executions.length === 0}
    <div class="atlas-watchlist__state is-empty">
      <span>No broker accounts yet.</span>
      <Button onclick={onAddAccount}>Add an account</Button>
    </div>
  {:else}
    {#each accounts as account (account.id)}
      <section class="atlas-journal__account">
        <header class="atlas-journal__account-head">
          <span class="atlas-journal__account-name">{account.label}</span>
          <span class="atlas-journal__account-count">
            {brokerName(account.broker)} · {account.accountId} · {rowsOf(account.id).length} fills
          </span>

          <Button
            onclick={() => {
              pendingDelete = account.id;
              actionError = null;
            }}
          >
            Remove
          </Button>

          <AlertDialog
            open={pendingDelete === account.id}
            onOpenChange={(next) => {
              if (!next) {
                pendingDelete = null;
                actionError = null;
              }
            }}
          >
            <AlertDialogBackdrop />
            <AlertDialogContent aria-label={`Remove ${account.label}`}>
              <AlertDialogTitle>Remove this account?</AlertDialogTitle>
              <AlertDialogDescription>
                This removes {account.label} and its imported fills and imports. Trades already created
                from them stay in the journal.
              </AlertDialogDescription>
              {#if actionError}<FieldError match>{actionError}</FieldError>{/if}
              <div class="atlas-dialog-actions">
                <AlertDialogClose>Cancel</AlertDialogClose>
                <AlertDialogClose
                  data-variant="destructive"
                  action={() => removeAccount(account.id)}
                >
                  {#snippet children(state)}
                    {state.pending ? "Removing…" : "Remove account"}
                  {/snippet}
                </AlertDialogClose>
              </div>
            </AlertDialogContent>
          </AlertDialog>
        </header>

        {#if rowsOf(account.id).length === 0}
          <span class="atlas-journal__execution-empty">No fills yet.</span>
        {:else}
          {@render executionTimeline(rowsOf(account.id), account.label)}
        {/if}
      </section>
    {/each}

    {#each orphans as [accountId, rows] (accountId)}
      <section class="atlas-journal__account">
        <header class="atlas-journal__account-head">
          <span class="atlas-journal__account-name">Unknown account</span>
          <span class="atlas-journal__account-count">{accountId} · {rows.length} fills</span>
        </header>
        {@render executionTimeline(rows, "Unknown account")}
      </section>
    {/each}

    <Toolbar class="atlas-journal__execution-actions" aria-label="Execution actions">
      <ToolbarButton onclick={onAddAccount}>Add account</ToolbarButton>
      <ToolbarButton onclick={onImport}>Import tradebook</ToolbarButton>
    </Toolbar>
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
