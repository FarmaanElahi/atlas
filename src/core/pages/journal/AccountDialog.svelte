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
  import { Input } from "@ui-sdk/svelte/input";
  import { Select, SelectContent, SelectTrigger, SelectValue } from "@ui-sdk/svelte/select";
  import { BROKERS, type BrokerId } from "@atlas/core/lib/journal/brokers";

  interface Props {
    onClose: () => void;
    onSaved: () => Promise<void> | void;
  }

  let { onClose, onSaved }: Props = $props();

  const CLIENT_ID = "atlas-journal-account-client";

  let open = $state(true);
  let broker = $state<BrokerId>("zerodha");
  let label = $state("");
  let accountId = $state("");
  let busy = $state(false);
  let error = $state<string | null>(null);

  const api = () => window.atlasJournal;
  const brokerItems = BROKERS.map((item) => ({ value: item.id, label: item.name }));

  async function submit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const journal = api();
    if (!journal || busy) return;

    const clientId = accountId.trim();
    if (clientId === "") {
      error = "Enter the broker client id.";
      return;
    }

    busy = true;
    error = null;
    try {
      await journal.addAccount({ broker, accountId: clientId, label });
      await onSaved();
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
  <DialogContent aria-label="New broker account" initialFocus={`#${CLIENT_ID}`}>
    <form class="atlas-dialog-form" onsubmit={(event) => void submit(event)}>
      <div class="atlas-dialog-title-row">
        <DialogTitle>New broker account</DialogTitle>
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

      <p class="atlas-journal__dialog-note">
        Accounts belong to this journal. The same account is used for execution imports and capital
        entries.
      </p>

      <Field>
        <FieldLabel>Broker</FieldLabel>
        <Select
          items={brokerItems}
          value={broker}
          onValueChange={(value) => (broker = value as BrokerId)}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent />
        </Select>
      </Field>

      <Field>
        <FieldLabel>Label (optional)</FieldLabel>
        <Input type="text" bind:value={label} />
        <span class="atlas-journal__field-hint">
          Shown in the ledger, account picker, and executions. Defaults to the client id.
        </span>
      </Field>

      <Field>
        <FieldLabel>Broker client id</FieldLabel>
        <Input
          id={CLIENT_ID}
          type="text"
          placeholder="e.g. AB1234"
          spellcheck="false"
          autocomplete="off"
          bind:value={accountId}
          required
        />
        <span class="atlas-journal__field-hint">
          Use this exact client id for every execution upload. A different id creates a different
          account.
        </span>
      </Field>

      {#if error}
        <FieldError match>{error}</FieldError>
      {/if}

      <div class="atlas-dialog-actions">
        <Button disabled={busy} onclick={close}>Cancel</Button>
        <Button data-variant="solid" type="submit" disabled={busy}>
          {busy ? "Adding…" : "Add account"}
        </Button>
      </div>
    </form>
  </DialogContent>
</Dialog>
