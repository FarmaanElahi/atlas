<script lang="ts">
  import { onMount } from "svelte";

  interface Props {
    onSave: (title: string) => Promise<void>;
    onClose: () => void;
    initialTitle?: string;
    heading?: string;
  }

  let { onSave, onClose, initialTitle = "", heading = "Add new list" }: Props = $props();

  let dialog = $state<HTMLDialogElement>();
  let input = $state<HTMLInputElement>();
  let title = $state("");
  let saving = $state(false);
  let error = $state("");

  onMount(() => {
    title = initialTitle;
    dialog?.showModal();
    input?.focus();
    input?.select();
  });

  async function submit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const value = title.trim();
    if (!value || saving) return;

    saving = true;
    error = "";
    try {
      await onSave(value);
      dialog?.close();
      onClose();
    } catch (reason) {
      error = reason instanceof Error ? reason.message : "Could not save the watchlist.";
    } finally {
      saving = false;
    }
  }

  function close(): void {
    if (saving) return;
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
  <form class="atlas-watchlist__form" onsubmit={(event) => void submit(event)}>
    <div class="atlas-watchlist__panel-header">
      <span>{heading}</span>
      <button
        class="atlas-watchlist__panel-close"
        type="button"
        aria-label={`Close ${heading.toLowerCase()}`}
        disabled={saving}
        onclick={close}
      >
        ×
      </button>
    </div>

    <div class="atlas-watchlist__form-body">
      <label class="atlas-watchlist__field">
        <span>Name</span>
        <input
          class="atlas-watchlist__field-input"
          type="text"
          bind:this={input}
          bind:value={title}
          placeholder="Watchlist name"
          maxlength="80"
          disabled={saving}
        />
      </label>
      {#if error}<p class="atlas-watchlist__panel-error">{error}</p>{/if}
    </div>

    <div class="atlas-watchlist__form-actions">
      <button class="atlas-watchlist__button" type="button" disabled={saving} onclick={close}>
        Cancel
      </button>
      <button
        class="atlas-watchlist__button is-primary"
        type="submit"
        disabled={!title.trim() || saving}
      >
        {saving ? "Saving…" : "Save"}
      </button>
    </div>
  </form>
</dialog>
