<script lang="ts">
  import {
    AlertDialog,
    AlertDialogBackdrop,
    AlertDialogClose,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogTitle,
  } from "@ui-sdk/svelte/alert-dialog";
  import { FieldError } from "@ui-sdk/svelte/field";

  interface Props {
    heading: string;
    message: string;
    confirmLabel?: string;
    onConfirm: () => Promise<void>;
    onClose: () => void;
  }

  let { heading, message, confirmLabel = "Delete", onConfirm, onClose }: Props = $props();

  const CANCEL_ID = "atlas-confirm-cancel";

  let open = $state(true);
  let error = $state("");

  async function confirm(): Promise<void> {
    error = "";
    try {
      await onConfirm();
    } catch (reason) {
      error = reason instanceof Error ? reason.message : "Could not complete the action.";
      // A rejection keeps the alert dialog open, so the error stays readable.
      throw reason;
    }
  }
</script>

<AlertDialog
  bind:open
  onOpenChangeComplete={(next) => {
    if (!next) onClose();
  }}
>
  <AlertDialogBackdrop />
  <AlertDialogContent aria-label={heading} initialFocus={`#${CANCEL_ID}`}>
    <AlertDialogTitle>{heading}</AlertDialogTitle>
    <AlertDialogDescription>{message}</AlertDialogDescription>
    {#if error}<FieldError match>{error}</FieldError>{/if}

    <div class="atlas-dialog-actions">
      <AlertDialogClose id={CANCEL_ID}>Cancel</AlertDialogClose>
      <AlertDialogClose value="confirm" data-variant="destructive" action={confirm}>
        {#snippet children(state)}
          {state.pending ? "Deleting…" : confirmLabel}
        {/snippet}
      </AlertDialogClose>
    </div>
  </AlertDialogContent>
</AlertDialog>
