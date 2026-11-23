<script lang="ts">
  import { Button } from "@ui-sdk/svelte/button";
  import {
    Dialog,
    DialogBackdrop,
    DialogClose,
    DialogContent,
    DialogTitle,
  } from "@ui-sdk/svelte/dialog";
  import { Field, FieldLabel, FieldError } from "@ui-sdk/svelte/field";
  import { FileInput, FileInputDropzone, FileInputTrigger } from "@ui-sdk/svelte/file-input";
  import { Select, SelectContent, SelectTrigger, SelectValue } from "@ui-sdk/svelte/select";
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

  let open = $state(true);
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
  const accountItems = $derived(
    accounts.map((account) => ({
      value: account.id,
      label: `${account.label} (${brokerName(account.broker)}) · ${account.accountId}`,
    })),
  );

  $effect(() => {
    if (accounts.length === 0) {
      if (accountId !== "") accountId = "";
      return;
    }
    if (!accounts.some((account) => account.id === accountId)) {
      accountId = accounts[0]?.id ?? "";
    }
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

  async function chooseFile(files: File[]): Promise<void> {
    const file = files[0];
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

  function close(): void {
    if (!busy) open = false;
  }
</script>

<Dialog
  bind:open
  modal
  onOpenChange={(next, details) => {
    if (!next && busy) details.cancel();
  }}
  onOpenChangeComplete={(next) => {
    if (!next) onClose();
  }}
>
  <DialogBackdrop />
  <DialogContent aria-label="Import tradebook">
    <div class="atlas-dialog-title-row">
      <DialogTitle>Import tradebook</DialogTitle>
      <DialogClose aria-label="Close" disabled={busy}>
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path
            d="m4 4 8 8M12 4l-8 8"
            fill="none"
            stroke="currentColor"
            stroke-width="1.4"
            stroke-linecap="round"
          ></path>
        </svg>
      </DialogClose>
    </div>

    {#if committed}
      <p class="atlas-journal__dialog-note">
        Imported {committed.inserted} executions.
        {committed.duplicates > 0 ? `${committed.duplicates} were already present.` : ""}
      </p>
      <div class="atlas-dialog-actions">
        <Button data-variant="solid" onclick={onImported}>Done</Button>
      </div>
    {:else if accounts.length === 0}
      <p class="atlas-journal__dialog-note">
        Add a broker account first. The import uses one of this journal's accounts.
      </p>
      <div class="atlas-dialog-actions">
        <Button disabled={busy} onclick={close}>Cancel</Button>
        <Button data-variant="solid" onclick={onAddAccount}>Add account</Button>
      </div>
    {:else}
      <Field>
        <FieldLabel>Account</FieldLabel>
        <Select
          items={accountItems}
          value={accountId}
          onValueChange={(value) => chooseAccount(String(value))}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent />
        </Select>
        <span class="atlas-journal__field-hint">
          The same account list is used by the capital ledger.
        </span>
      </Field>

      {#if adapter}
        <Field>
          <FieldLabel>{adapter.name} (CSV)</FieldLabel>
          <FileInput
            accept=".csv,text/csv"
            maxFiles={1}
            disabled={busy}
            onValueChange={(files) => void chooseFile(files)}
          >
            <FileInputDropzone>
              <p>Drop a tradebook CSV here</p>
              <FileInputTrigger>Choose file</FileInputTrigger>
            </FileInputDropzone>
          </FileInput>
        </Field>
      {:else}
        <p class="atlas-journal__dialog-note">
          No tradebook adapter is registered for {selectedAccount
            ? brokerName(selectedAccount.broker)
            : "this broker"}. The account still exists; import will be available when an adapter is
          added.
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
        <FieldError match>{error}</FieldError>
      {/if}

      <div class="atlas-dialog-actions">
        <Button disabled={busy} onclick={close}>Cancel</Button>
        <Button
          data-variant="solid"
          disabled={busy || !adapter || !parsed || parsed.executions.length === 0}
          onclick={() => void commit()}
        >
          {busy ? "Working…" : `Import ${parsed ? parsed.executions.length : 0} fills`}
        </Button>
      </div>
    {/if}
  </DialogContent>
</Dialog>
