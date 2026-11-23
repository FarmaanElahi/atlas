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
  }

  let { onSave, onClose }: Props = $props();

  const NAME_ID = "atlas-section-name";

  let open = $state(true);
  let title = $state("New section");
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
      error = reason instanceof Error ? reason.message : "Could not add the section.";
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
  <DialogContent aria-label="Add section" initialFocus={`#${NAME_ID}`}>
    <form class="atlas-dialog-form" onsubmit={(event) => void submit(event)}>
      <div class="atlas-dialog-title-row">
        <DialogTitle>Add section</DialogTitle>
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
        <FieldLabel>Section name</FieldLabel>
        <Input id={NAME_ID} bind:value={title} maxlength={80} disabled={saving} />
      </Field>

      {#if error}<FieldError match>{error}</FieldError>{/if}

      <div class="atlas-dialog-actions">
        <Button type="button" disabled={saving} onclick={close}>Cancel</Button>
        <Button type="submit" disabled={!title.trim() || saving}>
          {saving ? "Adding…" : "Add"}
        </Button>
      </div>
    </form>
  </DialogContent>
</Dialog>
