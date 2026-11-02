<script lang="ts">
  import { onMount } from "svelte";
  import type { ChartInkAddScanInput } from "@atlas/core/lib/chartink/types";

  interface Props {
    onAdd: (input: ChartInkAddScanInput) => Promise<void>;
    onClose: () => void;
  }

  let { onAdd, onClose }: Props = $props();

  let dialog = $state<HTMLDialogElement>();
  let nameInput = $state<HTMLInputElement>();
  let name = $state("");
  let url = $state("");
  let saving = $state(false);
  let error = $state("");

  onMount(() => {
    dialog?.showModal();
    nameInput?.focus();
  });

  async function submit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (saving) return;

    const scanName = name.trim();
    const scanUrl = url.trim();
    if (!scanName || !scanUrl) return;

    saving = true;
    error = "";
    try {
      await onAdd({ name: scanName, url: scanUrl });
      dialog?.close();
      onClose();
    } catch (reason) {
      error = reason instanceof Error ? reason.message : "Could not add the scan.";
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
  aria-label="Add ChartInk scan"
  bind:this={dialog}
  oncancel={(event) => {
    event.preventDefault();
    close();
  }}
>
  <form class="atlas-watchlist__form" onsubmit={(event) => void submit(event)}>
    <div class="atlas-watchlist__panel-header">
      <span>Add ChartInk scan</span>
      <button
        class="atlas-watchlist__panel-close"
        type="button"
        aria-label="Close add scan"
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
          bind:this={nameInput}
          bind:value={name}
          placeholder="For example, Committed buying"
          maxlength="80"
          disabled={saving}
        />
      </label>

      <label class="atlas-watchlist__field">
        <span>ChartInk scan link</span>
        <input
          class="atlas-watchlist__field-input"
          type="url"
          bind:value={url}
          placeholder="https://chartink.com/screener/…"
          spellcheck="false"
          disabled={saving}
        />
      </label>

      <p class="atlas-chartink__dialog-note">
        Atlas reads the scan definition from ChartInk each time it runs. The scan link must be a
        <code>/screener/…</code> page.
      </p>

      {#if error}<p class="atlas-watchlist__panel-error">{error}</p>{/if}
    </div>

    <div class="atlas-watchlist__form-actions">
      <button class="atlas-watchlist__button" type="button" disabled={saving} onclick={close}>
        Cancel
      </button>
      <button
        class="atlas-watchlist__button is-primary"
        type="submit"
        disabled={!name.trim() || !url.trim() || saving}
      >
        {saving ? "Checking scan…" : "Add scan"}
      </button>
    </div>
  </form>
</dialog>
