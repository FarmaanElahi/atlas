<script lang="ts">
  import { onMount } from "svelte";
  import type { WatchList } from "@atlas/core/lib/watchlist/watchlist";

  interface Props {
    lists: Awaited<ReturnType<WatchList["getAllLists"]>>;
    onSave: (title: string, memberListIds: string[]) => Promise<void>;
    onClose: () => void;
    initialTitle?: string;
    initialMemberListIds?: string[];
    heading?: string;
  }

  let {
    lists,
    onSave,
    onClose,
    initialTitle = "",
    initialMemberListIds = [],
    heading = "Add combo list",
  }: Props = $props();

  let dialog = $state<HTMLDialogElement>();
  let input = $state<HTMLInputElement>();
  let title = $state("");
  let selectedIds = $state<string[]>([]);
  let saving = $state(false);
  let error = $state("");

  let hostLists = $derived(Object.values(lists).filter((list) => list.kind === "host"));
  let canSave = $derived(!!title.trim() && selectedIds.length > 0 && !saving);

  onMount(() => {
    title = initialTitle;
    selectedIds = [...initialMemberListIds];
    dialog?.showModal();
    input?.focus();
    input?.select();
  });

  function toggle(id: string): void {
    selectedIds = selectedIds.includes(id)
      ? selectedIds.filter((item) => item !== id)
      : [...selectedIds, id];
  }

  async function submit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (!canSave) return;

    saving = true;
    error = "";
    try {
      await onSave(title.trim(), selectedIds);
      dialog?.close();
      onClose();
    } catch (reason) {
      error = reason instanceof Error ? reason.message : "Could not save the combo list.";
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
          placeholder="Combo name"
          maxlength="80"
          disabled={saving}
        />
      </label>

      <div class="atlas-watchlist__combo-lists">
        <span class="atlas-watchlist__field-label">Lists in this combo</span>
        {#each hostLists as list (list.id)}
          <label class="atlas-watchlist__combo-option">
            <input
              type="checkbox"
              checked={selectedIds.includes(list.id)}
              disabled={saving}
              onchange={() => toggle(list.id)}
            />
            <span>{list.title}</span>
          </label>
        {/each}
        {#if !hostLists.length}
          <span class="atlas-watchlist__panel-state">No host watchlists available.</span>
        {/if}
      </div>

      {#if !selectedIds.length && hostLists.length}
        <p class="atlas-watchlist__panel-state">Select at least one list.</p>
      {/if}
      {#if error}<p class="atlas-watchlist__panel-error">{error}</p>{/if}
    </div>

    <div class="atlas-watchlist__form-actions">
      <button class="atlas-watchlist__button" type="button" disabled={saving} onclick={close}>
        Cancel
      </button>
      <button class="atlas-watchlist__button is-primary" type="submit" disabled={!canSave}>
        {saving ? "Saving…" : "Save"}
      </button>
    </div>
  </form>
</dialog>
