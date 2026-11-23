<script lang="ts">
  import { FieldError } from "@ui-sdk/svelte/field";
  import { Button } from "@ui-sdk/svelte/button";
  import {
    Dialog,
    DialogBackdrop,
    DialogClose,
    DialogContent,
    DialogTitle,
  } from "@ui-sdk/svelte/dialog";
  import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
  } from "@ui-sdk/svelte/select";
  import type { ListSummary } from "@atlas/core/lib/watchlist/watchlist";
  import type { ShortcutBindings, ShortcutGroup } from "@atlas/core/lib/chartink/types";

  interface Props {
    groups: ShortcutGroup[];
    bindings: ShortcutBindings;
    lists: ListSummary[];
    onSave: (groups: ShortcutGroup[], bindings: ShortcutBindings) => Promise<void>;
    onClose: () => void;
  }

  let { groups, bindings, lists, onSave, onClose }: Props = $props();

  let open = $state(true);
  // The dialog mounts fresh, so these are the starting drafts.
  // svelte-ignore state_referenced_locally
  let draftGroups = $state<ShortcutGroup[]>(
    groups.map((group) => ({ ...group, keys: [...group.keys] })),
  );
  // svelte-ignore state_referenced_locally
  let draftBindings = $state<ShortcutBindings>({ ...bindings });
  let saving = $state(false);
  let error = $state("");

  let usedKeys = $derived(new Set(draftGroups.flatMap((group) => group.keys)));
  let usedListIds = $derived(
    new Set(
      Object.entries(draftBindings)
        .filter(([key, listId]) => usedKeys.has(Number(key)) && !!listId)
        .map(([, listId]) => listId),
    ),
  );

  function nextKey(): number | null {
    for (let key = 1; key <= 9; key += 1) {
      if (!usedKeys.has(key)) return key;
    }
    return null;
  }

  function addGroup(): void {
    draftGroups = [...draftGroups, { id: crypto.randomUUID(), keys: [] }];
  }

  function removeGroup(group: ShortcutGroup): void {
    const keys = new Set(group.keys);
    draftGroups = draftGroups.filter((item) => item.id !== group.id);
    draftBindings = Object.fromEntries(
      Object.entries(draftBindings).filter(([key]) => !keys.has(Number(key))),
    );
  }

  function addKey(group: ShortcutGroup): void {
    const key = nextKey();
    if (key === null) return;

    draftGroups = draftGroups.map((item) =>
      item.id === group.id ? { ...item, keys: [...item.keys, key].sort((a, b) => a - b) } : item,
    );

    const available = lists.find((list) => !usedListIds.has(list.id));
    if (available) draftBindings = { ...draftBindings, [String(key)]: available.id };
  }

  function removeKey(group: ShortcutGroup, key: number): void {
    draftGroups = draftGroups.map((item) =>
      item.id === group.id ? { ...item, keys: item.keys.filter((value) => value !== key) } : item,
    );
    if (!draftBindings[String(key)]) return;
    const next = { ...draftBindings };
    delete next[String(key)];
    draftBindings = next;
  }

  function setBinding(key: number, listId: string): void {
    const next = { ...draftBindings };
    if (listId && listId !== "none") next[String(key)] = listId;
    else delete next[String(key)];
    draftBindings = next;
  }

  function optionsFor(key: number): ListSummary[] {
    const current = draftBindings[String(key)];
    return lists.filter((list) => list.id === current || !usedListIds.has(list.id));
  }

  function groupNumber(group: ShortcutGroup): number {
    return draftGroups.findIndex((item) => item.id === group.id) + 1;
  }

  async function save(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (saving) return;

    saving = true;
    error = "";
    try {
      await onSave(draftGroups, draftBindings);
      open = false;
    } catch (reason) {
      error = reason instanceof Error ? reason.message : "Could not save shortcut groups.";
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
  <DialogContent aria-label="Shortcut groups">
    <div class="atlas-dialog-title-row">
      <DialogTitle>Shortcut groups</DialogTitle>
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

    <form class="atlas-dialog-form" onsubmit={(event) => void save(event)}>
      <p class="atlas-chartink__dialog-note">
        Each group keeps a symbol in only one of its watchlists. Press a number key in ChartInk to
        add, move, or remove the focused symbol.
      </p>

      {#if lists.length === 0}
        <span class="atlas-watchlist__panel-state">No host watchlists are available.</span>
      {/if}

      {#if draftGroups.length === 0}
        <div class="atlas-chartink__groups-empty">
          <span>No shortcut groups yet.</span>
          <Button onclick={addGroup}>Add group</Button>
        </div>
      {:else}
        <div class="atlas-chartink__group-list">
          {#each draftGroups as group (group.id)}
            <section class="atlas-chartink__group">
              <div class="atlas-chartink__group-header">
                <span>Group {groupNumber(group)}</span>
                <Button
                  aria-label={`Remove group ${groupNumber(group)}`}
                  title="Remove group"
                  onclick={() => removeGroup(group)}
                >
                  ×
                </Button>
              </div>

              {#if group.keys.length === 0}
                <p class="atlas-chartink__group-empty">No keys in this group.</p>
              {:else}
                {#each group.keys as key (key)}
                  <div class="atlas-chartink__group-row">
                    <span class="atlas-chartink__key-label">Key {key}</span>
                    <Select
                      value={draftBindings[String(key)] ?? "none"}
                      onValueChange={(value) => {
                        if (value) setBinding(key, value);
                      }}
                    >
                      <SelectTrigger
                        aria-label={`Watchlist for key ${key}`}
                        disabled={saving || lists.length === 0}
                      >
                        <SelectValue placeholder="Choose watchlist" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Choose watchlist</SelectItem>
                        {#each optionsFor(key) as list (list.id)}
                          <SelectItem value={list.id}>{list.title}</SelectItem>
                        {/each}
                      </SelectContent>
                    </Select>
                    <Button
                      aria-label={`Remove key ${key}`}
                      title="Remove key"
                      onclick={() => removeKey(group, key)}
                    >
                      ×
                    </Button>
                  </div>
                {/each}
              {/if}

              <Button disabled={nextKey() === null} onclick={() => addKey(group)}>+ Add key</Button>
            </section>
          {/each}
        </div>

        <Button onclick={addGroup}>Add group</Button>
      {/if}

      {#if error}<FieldError match>{error}</FieldError>{/if}

      <div class="atlas-dialog-actions">
        <Button type="button" disabled={saving} onclick={close}>Cancel</Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Saving…" : "Save groups"}
        </Button>
      </div>
    </form>
  </DialogContent>
</Dialog>
