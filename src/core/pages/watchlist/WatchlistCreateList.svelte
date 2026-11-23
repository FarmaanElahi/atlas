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

  interface Props {
    onSave: (title: string) => Promise<void>;
    onClose: () => void;
    initialTitle?: string;
    heading?: string;
    finalFocus?: "none" | string;
  }

  let {
    onSave,
    onClose,
    initialTitle = "",
    heading = "Add new list",
    finalFocus = "none",
  }: Props = $props();

  const NAME_ID = "atlas-create-list-name";

  // The dialog mounts fresh each time, so the first prop value is the initial
  // title. Later changes come from the input, not the prop.
  // svelte-ignore state_referenced_locally
  let title = $state(initialTitle);
  let open = $state(true);
  let saving = $state(false);
  let error = $state("");

  async function submit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const value = title.trim();
    if (!value || saving) return;

    saving = true;
    error = "";
    try {
      await onSave(value);
      open = false;
    } catch (reason) {
      error = reason instanceof Error ? reason.message : "Could not save the watchlist.";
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

  // Close first, so ui-sdk can run its exit; the page restores focus after.
  function onOpenChangeComplete(next: boolean): void {
    if (!next) onClose();
  }
</script>

<Dialog bind:open modal="trap-focus" {onOpenChange} {onOpenChangeComplete}>
  <DialogBackdrop />
  <DialogContent aria-label={heading} initialFocus={`#${NAME_ID}`} {finalFocus}>
    <form class="atlas-dialog-form" onsubmit={(event) => void submit(event)}>
      <div class="atlas-dialog-title-row">
        <DialogTitle>{heading}</DialogTitle>
        <DialogClose aria-label={`Close ${heading.toLowerCase()}`} disabled={saving}>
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
          type="text"
          bind:value={title}
          placeholder="Watchlist name"
          maxlength={80}
          disabled={saving}
        />
      </Field>

      {#if error}<FieldError match>{error}</FieldError>{/if}

      <div class="atlas-dialog-actions">
        <Button disabled={saving} onclick={close}>Cancel</Button>
        <Button data-variant="solid" type="submit" disabled={!title.trim() || saving}>
          {saving ? "Saving…" : "Save"}
        </Button>
      </div>
    </form>
  </DialogContent>
</Dialog>
