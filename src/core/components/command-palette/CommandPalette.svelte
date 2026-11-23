<script lang="ts">
  import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandGroupLabel,
    CommandInput,
    CommandItem,
    CommandList,
  } from "@ui-sdk/svelte/command";
  import {
    Dialog,
    DialogBackdrop,
    DialogClose,
    DialogContent,
    DialogTitle,
  } from "@ui-sdk/svelte/dialog";
  import { onMount } from "svelte";

  interface Props {
    widgets: { id: string; name: string }[];
    openWidget: (id: string) => void;
    closeWidget: () => void;
  }

  let { widgets, openWidget, closeWidget }: Props = $props();

  const INPUT_ID = "atlas-command-input";

  let open = $state(false);
  let query = $state("");

  function run(value: string): void {
    if (value.startsWith("go:")) openWidget(value.slice(3));
    else if (value === "close-panel") closeWidget();
    open = false;
  }

  onMount(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        event.stopPropagation();
        open = !open;
      }
    };

    // The chart lives in an iframe; listen on the host page too so the
    // shortcut works while the broker's own toolbar has focus.
    let topDocument: Document | null = null;
    try {
      topDocument = window.parent !== window ? window.parent.document : null;
    } catch {
      // A cross-origin host cannot be reached; the iframe shortcut still works.
    }

    const targets = topDocument ? [document, topDocument] : [document];
    for (const target of targets) target.addEventListener("keydown", onKey, true);
    return () => {
      for (const target of targets) target.removeEventListener("keydown", onKey, true);
    };
  });
</script>

<Dialog
  bind:open
  onOpenChange={(next) => {
    if (next) query = "";
  }}
>
  <DialogBackdrop />
  <DialogContent
    aria-label="Command palette"
    initialFocus={`#${INPUT_ID}`}
    class="atlas-command-dialog"
  >
    <div class="atlas-dialog-title-row">
      <DialogTitle>Commands</DialogTitle>
      <DialogClose aria-label="Close command palette">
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

    <Command bind:query onAction={run}>
      <div class="atlas-command-search">
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" stroke-width="1.3"
          ></circle>
          <path
            d="m10.5 10.5 3 3"
            fill="none"
            stroke="currentColor"
            stroke-width="1.3"
            stroke-linecap="round"
          ></path>
        </svg>
        <CommandInput id={INPUT_ID} aria-label="Search commands" placeholder="Go to a page…" />
      </div>

      <CommandEmpty>No commands found.</CommandEmpty>

      <CommandList class="atlas-command-list">
        <CommandGroup>
          <CommandGroupLabel>Pages</CommandGroupLabel>
          {#each widgets as widget (widget.id)}
            <CommandItem value={`go:${widget.id}`}>
              <span class="atlas-command-name">Go to {widget.name}</span>
            </CommandItem>
          {/each}
        </CommandGroup>

        <CommandGroup>
          <CommandGroupLabel>Panel</CommandGroupLabel>
          <CommandItem value="close-panel">
            <span class="atlas-command-name">Close panel</span>
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </Command>

    <p class="atlas-command-hint">
      <kbd>⌘K</kbd> or <kbd>Ctrl K</kbd> from the chart
    </p>
  </DialogContent>
</Dialog>
