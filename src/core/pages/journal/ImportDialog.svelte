<script lang="ts">
  import { onMount } from "svelte";
  import type { MatchingPolicy, ParseResult } from "@atlas/core/lib/journal/types";

  interface Props {
    accounts: { id: string; accountId: string }[];
    onClose: () => void;
    onImported: () => void;
  }

  let { accounts, onClose, onImported }: Props = $props();

  let accountId = $state("");
  let fileName = $state("");
  let raw = $state("");
  let parsed = $state<ParseResult | null>(null);
  let duplicates = $state(0);
  let busy = $state(false);
  let error = $state<string | null>(null);
  let committed = $state<{ inserted: number; duplicates: number; trades: number } | null>(null);
  let policy = $state<MatchingPolicy>("fifo");

  const journalApi = () => window.atlasJournal;

  const knownAccount = $derived(
    accounts.find((account) => account.accountId === accountId.trim()) ?? null,
  );

  onMount(() => {
    accountId = accounts[0]?.accountId ?? "";

    const onKeydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeydown);
    return () => window.removeEventListener("keydown", onKeydown);
  });

  async function chooseFile(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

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
      const result = api.parse({ adapterId: "zerodha", content: text });
      const account = accounts.find((item) => item.accountId === accountId.trim());
      const existing = account
        ? await api.countExisting(
            account.id,
            result.executions.map((execution) => execution.brokerTradeId),
          )
        : 0;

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
    if (!api || !parsed) return;

    if (accountId.trim() === "") {
      error = "Enter an account id before importing.";
      return;
    }

    busy = true;
    error = null;
    try {
      const result = await api.commitImport({
        accountId: accountId.trim(),
        adapterId: "zerodha",
        fileName,
        raw,
        // Reactive state is proxied; the bridge needs plain values.
        executions: $state.snapshot(parsed.executions),
        errors: $state.snapshot(parsed.errors),
        totalRows: parsed.totalRows,
      });
      // Grouping filters on the account record id, not the client id.
      const accounts = await api.listAccounts();
      const account = accounts.find((item) => item.accountId === accountId.trim());
      const grouped = account
        ? await api.importExecutions(account.id, policy)
        : { created: 0, skipped: 0 };
      committed = {
        inserted: result.inserted,
        duplicates: result.duplicates,
        trades: grouped.created,
      };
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
          Imported {committed.inserted} executions and created {committed.trades} trades.
          {committed.duplicates > 0 ? `${committed.duplicates} were already present.` : ""}
        </p>
        <div class="atlas-journal__dialog-actions">
          <button class="atlas-journal__primary" type="button" onclick={onImported}>Done</button>
        </div>
      </div>
    {:else}
      <div class="atlas-journal__dialog-body">
        <label class="atlas-journal__field">
          <span class="atlas-journal__field-label">Account</span>
          <input
            class="atlas-journal__input"
            type="text"
            list="atlas-journal-accounts"
            placeholder="Broker client id"
            spellcheck="false"
            autocomplete="off"
            value={accountId}
            oninput={(event) => (accountId = event.currentTarget.value)}
          />
          <datalist id="atlas-journal-accounts">
            {#each accounts as account (account.id)}
              <option value={account.accountId}></option>
            {/each}
          </datalist>
          <span class="atlas-journal__field-hint">
            {accountId.trim() === ""
              ? "Required. Use your broker client id."
              : knownAccount
                ? "Existing account."
                : "A new account will be created."}
          </span>
        </label>

        <label class="atlas-journal__field">
          <span class="atlas-journal__field-label">Matching</span>
          <select
            class="atlas-journal__input"
            value={policy}
            onchange={(event) => (policy = event.currentTarget.value as MatchingPolicy)}
          >
            <option value="fifo">FIFO</option>
            <option value="lifo">LIFO</option>
            <option value="wavg">Weighted average</option>
          </select>
        </label>

        <label class="atlas-journal__field">
          <span class="atlas-journal__field-label">Zerodha Console tradebook (CSV)</span>
          <input
            class="atlas-journal__file"
            type="file"
            accept=".csv,text/csv"
            onchange={(event) => void chooseFile(event)}
          />
        </label>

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
            disabled={busy || !parsed || parsed.executions.length === 0}
            onclick={() => void commit()}
          >
            {busy ? "Working…" : `Import ${parsed ? parsed.executions.length : 0} fills`}
          </button>
        </div>
      </div>
    {/if}
  </div>
</div>
