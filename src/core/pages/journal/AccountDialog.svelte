<script lang="ts">
  import { onMount } from "svelte";
  import { BROKERS, type BrokerId } from "@atlas/core/lib/journal/brokers";

  interface Props {
    onClose: () => void;
    onSaved: () => Promise<void> | void;
  }

  let { onClose, onSaved }: Props = $props();

  let broker = $state<BrokerId>("zerodha");
  let label = $state("");
  let accountId = $state("");
  let busy = $state(false);
  let error = $state<string | null>(null);

  const api = () => window.atlasJournal;

  onMount(() => {
    const onKeydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeydown);
    return () => window.removeEventListener("keydown", onKeydown);
  });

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
</script>

<div
  class="atlas-journal__overlay"
  role="presentation"
  onclick={(event) => {
    if (event.target === event.currentTarget) onClose();
  }}
>
  <div
    class="atlas-journal__dialog"
    role="dialog"
    aria-modal="true"
    aria-label="New broker account"
  >
    <header class="atlas-journal__dialog-head">
      <h2 class="atlas-journal__dialog-title">New broker account</h2>
      <button
        class="atlas-journal__dialog-close"
        type="button"
        aria-label="Close"
        onclick={onClose}
      >
        ×
      </button>
    </header>

    <form class="atlas-journal__dialog-body" onsubmit={(event) => void submit(event)}>
      <p class="atlas-journal__dialog-note">
        Accounts belong to this journal. The same account is used for execution imports and capital
        entries.
      </p>

      <label class="atlas-journal__field">
        <span class="atlas-journal__field-label">Broker</span>
        <select
          class="atlas-journal__input"
          value={broker}
          onchange={(event) => {
            broker = event.currentTarget.value as BrokerId;
          }}
        >
          {#each BROKERS as item (item.id)}
            <option value={item.id}>{item.name}</option>
          {/each}
        </select>
      </label>

      <label class="atlas-journal__field">
        <span class="atlas-journal__field-label">Label (optional)</span>
        <input
          class="atlas-journal__input"
          type="text"
          placeholder="e.g. Zerodha — Insha"
          bind:value={label}
        />
        <span class="atlas-journal__field-hint">
          Shown in the ledger, account picker, and executions. Defaults to the client id.
        </span>
      </label>

      <label class="atlas-journal__field">
        <span class="atlas-journal__field-label">Broker client id</span>
        <input
          class="atlas-journal__input"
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
      </label>

      {#if error}
        <p class="atlas-journal__dialog-error" role="alert">{error}</p>
      {/if}

      <div class="atlas-journal__dialog-actions">
        <button class="atlas-journal__link" type="button" onclick={onClose}>Cancel</button>
        <button class="atlas-journal__primary" type="submit" disabled={busy}>
          {busy ? "Adding…" : "Add account"}
        </button>
      </div>
    </form>
  </div>
</div>
