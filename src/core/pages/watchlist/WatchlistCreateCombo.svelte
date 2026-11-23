<script lang="ts">
  import { Button } from "@ui-sdk/svelte/button";
  import { Checkbox, CheckboxGroup, CheckboxIndicator } from "@ui-sdk/svelte/checkbox";
  import {
    Dialog,
    DialogBackdrop,
    DialogClose,
    DialogContent,
    DialogTitle,
  } from "@ui-sdk/svelte/dialog";
  import { Field, FieldLabel, FieldLegend, FieldSet, FieldError } from "@ui-sdk/svelte/field";
  import { Input } from "@ui-sdk/svelte/input";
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

  const NAME_ID = "atlas-combo-name";

  let open = $state(true);
  // svelte-ignore state_referenced_locally
  let title = $state(initialTitle);
  // svelte-ignore state_referenced_locally
  let selectedIds = $state<string[]>([...initialMemberListIds]);
  let saving = $state(false);
  let error = $state("");

  let hostLists = $derived(Object.values(lists).filter((list) => list.kind === "host"));
  let canSave = $derived(!!title.trim() && selectedIds.length > 0 && !saving);

  async function submit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (!canSave) return;

    saving = true;
    error = "";
    try {
      await onSave(title.trim(), selectedIds);
      open = false;
    } catch (reason) {
      error = reason instanceof Error ? reason.message : "Could not save the combo list.";
    } finally {
      saving = false;
    }
  }

  function close(): void {
    if (saving) return;
    open = false;
  }

  function onOpenChange(next: boolean, details: { cancel: () => void }): void {
    if (next) return;
    if (saving) details.cancel();
  }

  function onOpenChangeComplete(next: boolean): void {
    if (!next) onClose();
  }
</script>

<Dialog bind:open modal {onOpenChange} {onOpenChangeComplete}>
  <DialogBackdrop />
  <DialogContent aria-label={heading} initialFocus={`#${NAME_ID}`}>
    <form class="atlas-dialog-form" onsubmit={(event) => void submit(event)}>
      <div class="atlas-dialog-title-row">
        <DialogTitle>{heading}</DialogTitle>
        <DialogClose aria-label="Close" disabled={saving}>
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

      <Field>
        <FieldLabel>Name</FieldLabel>
        <Input
          id={NAME_ID}
          bind:value={title}
          placeholder="Combo name"
          maxlength={80}
          disabled={saving}
        />
      </Field>

      <FieldSet disabled={saving}>
        <FieldLegend>Lists in this combo</FieldLegend>
        <CheckboxGroup
          value={selectedIds}
          onValueChange={(next) => (selectedIds = next)}
          disabled={saving}
        >
          {#each hostLists as list (list.id)}
            <label class="atlas-watchlist__combo-option">
              <Checkbox value={list.id}>
                <CheckboxIndicator />
              </Checkbox>
              <span>{list.title}</span>
            </label>
          {/each}
        </CheckboxGroup>
        {#if !hostLists.length}
          <span class="atlas-watchlist__panel-state">No host watchlists available.</span>
        {/if}
      </FieldSet>

      {#if !selectedIds.length && hostLists.length}
        <p class="atlas-watchlist__panel-state">Select at least one list.</p>
      {/if}
      {#if error}<FieldError match>{error}</FieldError>{/if}

      <div class="atlas-dialog-actions">
        <Button type="button" disabled={saving} onclick={close}>Cancel</Button>
        <Button type="submit" disabled={!canSave}>
          {saving ? "Saving…" : "Save"}
        </Button>
      </div>
    </form>
  </DialogContent>
</Dialog>
