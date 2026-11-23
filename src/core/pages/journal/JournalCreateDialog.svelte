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
    onSave: (name: string) => Promise<void>;
    onClose: () => void;
  }

  let { onSave, onClose }: Props = $props();

  const NAME_ID = "atlas-journal-create-name";

  let open = $state(true);
  let name = $state("");
  let saving = $state(false);
  let error = $state("");

  async function submit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const value = name.trim();
    if (!value || saving) return;

    saving = true;
    error = "";
    try {
      await onSave(value);
      open = false;
    } catch (reason) {
      error = reason instanceof Error ? reason.message : "Could not create the journal.";
    } finally {
      saving = false;
    }
  }

  function close(): void {
    if (saving) return;
    open = false;
  }

  function onOpenChange(next: boolean, details: { cancel: () => void }): void {
    if (!next && saving) details.cancel();
  }
</script>

<Dialog
  bind:open
  modal
  {onOpenChange}
  onOpenChangeComplete={(next) => {
    if (!next) onClose();
  }}
>
  <DialogBackdrop />
  <DialogContent aria-label="New journal" initialFocus={`#${NAME_ID}`}>
    <form class="atlas-dialog-form" onsubmit={(event) => void submit(event)}>
      <div class="atlas-dialog-title-row">
        <DialogTitle>New journal</DialogTitle>
        <DialogClose aria-label="Close new journal" disabled={saving}>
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
          bind:value={name}
          placeholder="Journal name"
          maxlength={80}
          disabled={saving}
        />
      </Field>

      {#if error}
        <FieldError match>{error}</FieldError>
      {/if}

      <div class="atlas-dialog-actions">
        <Button disabled={saving} onclick={close}>Cancel</Button>
        <Button data-variant="solid" type="submit" disabled={!name.trim() || saving}>
          {saving ? "Creating…" : "Create"}
        </Button>
      </div>
    </form>
  </DialogContent>
</Dialog>
