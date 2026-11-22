<script lang="ts">
  import { onMount } from "svelte";
  import { getAdapter } from "@atlas/core/lib/journal/adapters";
  import { brokerName } from "@atlas/core/lib/journal/brokers";
  import type { BrokerAccount, ParseResult } from "@atlas/core/lib/journal/types";

  interface Props {
    accounts: BrokerAccount[];
    onClose: () => void;
    onImported: () => void;
    onCommitted: () => void;
    onAddAccount: () => void;
  }

  let { accounts, onClose, onImported, onCommitted, onAddAccount }: Props = $props();

  let accountId = $state("");
  let fileName = $state("");
  let raw = $state("");
  let parsed = $state<ParseResult | null>(null);
  let duplicates = $state(0);
  let busy = $state(false);
  let error = $state<string | null>(null);
  let committed = $state<{ inserted: number; duplicates: number } | null>(null);

  const journalApi = () => window.atlasJournal;

  const selectedAccount = $derived(accounts.find((account) => account.id === accountId) ?? null);
  const adapter = $derived(selectedAccount ? getAdapter(selectedAccount.broker) : undefined);

  $effect(() => {
    if (accounts.length === 0) {
      if (accountId !== "") accountId = "";
      return;
    }
    if (!accounts.some((account) => account.id === accountId)) {
      accountId = accounts[0]?.id ?? "";
    }
  });

  onMount(() => {
    const onKeydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeydown);
    return () => window.removeEventListener("keydown", onKeydown);
  });

  function chooseAccount(next: string): void {
    accountId = next;
    fileName = "";
    raw = "";
    parsed = null;
    duplicates = 0;
    committed = null;
    error = null;
  }

  async function chooseFile(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file || !selectedAccount || !adapter) return;

    const api = journalApi();
    if (!api) {
      error = "Journal API is not available.";
      return;
    }

    busy = true;
    error = null;
    committed = null;
    try {
      const text = await file.text();
      const result = api.parse({ adapterId: adapter.id, content: text });
      const existing = await api.countExisting(
        selectedAccount.id,
        result.executions.map((execution) => execution.brokerTradeId),
      );

      raw = text;
      fileName = file.name;
      parsed = result;
      duplicates = existing;
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause);
    } finally {
      busy = false;
    }
  }

  async function commit(): Promise<void> {
    const api = journalApi();
    if (!api || !parsed || !selectedAccount) return;

    busy = true;
    error = null;
    try {
      const result = await api.commitImport({
        accountId: selectedAccount.id,
        fileName,
        raw,
        // Reactive state is proxied; the bridge needs plain values.
        executions: $state.snapshot(parsed.executions),
        errors: $state.snapshot(parsed.errors),
        totalRows: parsed.totalRows,
      });
      committed = { inserted: result.inserted, duplicates: result.duplicates };
      onCommitted();
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause);
    } finally {
      busy = false;
    }
  }
</script>

<div
  class="atlas-journal__overlay"
  role="presentation"
  onclick={(event) => {
    if (event.target === event.currentTarget) onClose();
  }}
>
  <div class="atlas-journal__dialog" role="dialog" aria-modal="true" aria-label="Import tradebook">
    <header class="atlas-journal__dialog-head">
      <h2 class="atlas-journal__dialog-title">Import tradebook</h2>
      <button
        class="atlas-journal__dialog-close"
        type="button"
        aria-label="Close"
        onclick={onClose}
      >
        ×
      </button>
    </header>

    {#if committed}
      <div class="atlas-journal__dialog-body">
        <p class="atlas-journal__dialog-note">
          Imported {committed.inserted} executions.
          {committed.duplicates > 0 ? `${committed.duplicates} were already present.` : ""}
        </p>
        <div class="atlas-journal__dialog-actions">
          <button class="atlas-journal__primary" type="button" onclick={onImported}>Done</button>
        </div>
      </div>
    {:else if accounts.length === 0}
      <div class="atlas-journal__dialog-body">
        <p class="atlas-journal__dialog-note">
          Add a broker account first. The import uses one of this journal's accounts.
        </p>
        <div class="atlas-journal__dialog-actions">
          <button class="atlas-journal__link" type="button" onclick={onClose}>Cancel</button>
          <button class="atlas-journal__primary" type="button" onclick={onAddAccount}>
            Add account
          </button>
        </div>
      </div>
    {:else}
      <div class="atlas-journal__dialog-body">
        <label class="atlas-journal__field">
          <span class="atlas-journal__field-label">Account</span>
          <select
            class="atlas-journal__input"
            value={accountId}
            onchange={(event) => chooseAccount(event.currentTarget.value)}
          >
            {#each accounts as account (account.id)}
              <option value={account.id}>
                {account.label} ({brokerName(account.broker)}) · {account.accountId}
              </option>
            {/each}
          </select>
          <span class="atlas-journal__field-hint">
            The same account list is used by the capital ledger.
          </span>
        </label>

        {#if adapter}
          <label class="atlas-journal__field">
            <span class="atlas-journal__field-label">{adapter.name} (CSV)</span>
            <input
              class="atlas-journal__file"
              type="file"
              accept=".csv,text/csv"
              onchange={(event) => void chooseFile(event)}
            />
          </label>
        {:else}
          <p class="atlas-journal__dialog-note">
            No tradebook adapter is registered for {selectedAccount
              ? brokerName(selectedAccount.broker)
              : "this broker"}. The account still exists; import will be available when an adapter
            is added.
          </p>
        {/if}

        {#if fileName}
          <p class="atlas-journal__file-name">{fileName}</p>
        {/if}

        {#if parsed}
          <div class="atlas-journal__preview">
            <div class="atlas-journal__preview-total">
              <strong>{parsed.executions.length}</strong> executions
            </div>
            <div class="atlas-journal__preview-total">
              <strong>{duplicates}</strong> already imported
            </div>
            {#if parsed.errors.length > 0}
              <div class="atlas-journal__preview-errors">
                <strong>{parsed.errors.length}</strong> rows skipped
                <ul>
                  {#each parsed.errors.slice(0, 5) as item (item.row)}
                    <li>Row {item.row}: {item.reason}</li>
                  {/each}
                </ul>
              </div>
            {/if}
          </div>
        {/if}

        {#if error}
          <p class="atlas-journal__dialog-error" role="alert">{error}</p>
        {/if}

        <div class="atlas-journal__dialog-actions">
          <button class="atlas-journal__link" type="button" onclick={onClose}>Cancel</button>
          <button
            class="atlas-journal__primary"
            type="button"
            disabled={busy || !adapter || !parsed || parsed.executions.length === 0}
            onclick={() => void commit()}
          >
            {busy ? "Working…" : `Import ${parsed ? parsed.executions.length : 0} fills`}
          </button>
        </div>
      </div>
    {/if}
  </div>
</div>
