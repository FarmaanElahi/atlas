<script lang="ts">
  import { onMount } from "svelte";

  interface Props {
    heading: string;
    message: string;
    confirmLabel?: string;
    onConfirm: () => Promise<void>;
    onClose: () => void;
  }

  let { heading, message, confirmLabel = "Delete", onConfirm, onClose }: Props = $props();

  let dialog = $state<HTMLDialogElement>();
  let busy = $state(false);
  let error = $state("");

  onMount(() => {
    dialog?.showModal();
  });

  async function confirm(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (busy) return;

    busy = true;
    error = "";
    try {
      await onConfirm();
      dialog?.close();
      onClose();
    } catch (reason) {
      error = reason instanceof Error ? reason.message : "Could not complete the action.";
    } finally {
      busy = false;
    }
  }

  function close(): void {
    if (busy) return;
    dialog?.close();
    onClose();
  }
</script>

<dialog
  class="atlas-watchlist__dialog is-compact"
  aria-label={heading}
  bind:this={dialog}
  oncancel={(event) => {
    event.preventDefault();
    close();
  }}
>
  <form class="atlas-watchlist__form" onsubmit={(event) => void confirm(event)}>
    <div class="atlas-watchlist__panel-header">
      <span>{heading}</span>
      <button
        class="atlas-watchlist__panel-close"
        type="button"
        aria-label={`Close ${heading.toLowerCase()}`}
        disabled={busy}
        onclick={close}
      >
        ×
      </button>
    </div>

    <div class="atlas-watchlist__form-body">
      <p class="atlas-watchlist__confirm-message">{message}</p>
      {#if error}<p class="atlas-watchlist__panel-error">{error}</p>{/if}
    </div>

    <div class="atlas-watchlist__form-actions">
      <button class="atlas-watchlist__button" type="button" disabled={busy} onclick={close}>
        Cancel
      </button>
      <button class="atlas-watchlist__button is-danger" type="submit" disabled={busy}>
        {busy ? "Deleting…" : confirmLabel}
      </button>
    </div>
  </form>
</dialog>
