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
  import type { ChartInkAddScanInput } from "@atlas/core/lib/chartink/types";

  interface Props {
    onAdd: (input: ChartInkAddScanInput) => Promise<void>;
    onClose: () => void;
  }

  let { onAdd, onClose }: Props = $props();

  const NAME_ID = "atlas-scan-name";

  let open = $state(true);
  let name = $state("");
  let url = $state("");
  let saving = $state(false);
  let error = $state("");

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
      open = false;
    } catch (reason) {
      error = reason instanceof Error ? reason.message : "Could not add the scan.";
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
  <DialogContent aria-label="Add ChartInk scan" initialFocus={`#${NAME_ID}`}>
    <form class="atlas-dialog-form" onsubmit={(event) => void submit(event)}>
      <div class="atlas-dialog-title-row">
        <DialogTitle>Add ChartInk scan</DialogTitle>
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
          bind:value={name}
          maxlength={80}
          disabled={saving}
          placeholder="For example, Committed buying"
        />
      </Field>

      <Field>
        <FieldLabel>ChartInk scan link</FieldLabel>
        <Input
          type="url"
          bind:value={url}
          spellcheck="false"
          disabled={saving}
          placeholder="https://chartink.com/screener/…"
        />
      </Field>

      <p class="atlas-chartink__dialog-note">
        Atlas reads the scan definition from ChartInk each time it runs. The scan link must be a
        <code>/screener/…</code> page.
      </p>

      {#if error}<FieldError match>{error}</FieldError>{/if}

      <div class="atlas-dialog-actions">
        <Button type="button" disabled={saving} onclick={close}>Cancel</Button>
        <Button type="submit" disabled={!name.trim() || !url.trim() || saving}>
          {saving ? "Checking scan…" : "Add scan"}
        </Button>
      </div>
    </form>
  </DialogContent>
</Dialog>
