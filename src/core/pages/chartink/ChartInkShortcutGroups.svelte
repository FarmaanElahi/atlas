<script lang="ts">
  import { onMount } from "svelte";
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

  let dialog = $state<HTMLDialogElement>();
  let draftGroups = $state<ShortcutGroup[]>([]);
  let draftBindings = $state<ShortcutBindings>({});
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

  onMount(() => {
    draftGroups = groups.map((group) => ({ ...group, keys: [...group.keys] }));
    draftBindings = { ...bindings };
    dialog?.showModal();
  });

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
    if (listId) next[String(key)] = listId;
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
      dialog?.close();
      onClose();
    } catch (reason) {
      error = reason instanceof Error ? reason.message : "Could not save shortcut groups.";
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
  class="atlas-watchlist__dialog is-compact atlas-chartink__groups-dialog"
  aria-label="Shortcut groups"
  bind:this={dialog}
  oncancel={(event) => {
    event.preventDefault();
    close();
  }}
>
  <form class="atlas-watchlist__form" onsubmit={(event) => void save(event)}>
    <div class="atlas-watchlist__panel-header">
      <span>Shortcut groups</span>
      <button
        class="atlas-watchlist__panel-close"
        type="button"
        aria-label="Close shortcut groups"
        disabled={saving}
        onclick={close}
      >
        ×
      </button>
    </div>

    <div class="atlas-watchlist__form-body atlas-chartink__groups-body">
      <p class="atlas-chartink__dialog-note">
        Each group keeps a symbol in only one of its watchlists. Press a number key in ChartInk to
        add, move, or remove the focused symbol.
      </p>

      {#if lists.length === 0}
        <p class="atlas-watchlist__panel-error">No host watchlists are available.</p>
      {/if}

      {#if draftGroups.length === 0}
        <div class="atlas-chartink__groups-empty">
          <span>No shortcut groups yet.</span>
          <button class="atlas-watchlist__button" type="button" onclick={addGroup}>
            Add group
          </button>
        </div>
      {:else}
        <div class="atlas-chartink__group-list">
          {#each draftGroups as group (group.id)}
            <section class="atlas-chartink__group">
              <div class="atlas-chartink__group-header">
                <span>Group {groupNumber(group)}</span>
                <button
                  class="atlas-chartink__icon-button"
                  type="button"
                  aria-label={`Remove group ${groupNumber(group)}`}
                  title="Remove group"
                  onclick={() => removeGroup(group)}
                >
                  ×
                </button>
              </div>

              {#if group.keys.length === 0}
                <p class="atlas-chartink__group-empty">No keys in this group.</p>
              {:else}
                {#each group.keys as key (key)}
                  <div class="atlas-chartink__group-row">
                    <span class="atlas-chartink__key-label">Key {key}</span>
                    <select
                      class="atlas-chartink__select"
                      value={draftBindings[String(key)] ?? ""}
                      disabled={saving || lists.length === 0}
                      onchange={(event) =>
                        setBinding(key, (event.currentTarget as HTMLSelectElement).value)}
                    >
                      <option value="">Choose watchlist</option>
                      {#each optionsFor(key) as list (list.id)}
                        <option value={list.id}>{list.title}</option>
                      {/each}
                    </select>
                    <button
                      class="atlas-chartink__icon-button"
                      type="button"
                      aria-label={`Remove key ${key}`}
                      title="Remove key"
                      onclick={() => removeKey(group, key)}
                    >
                      ×
                    </button>
                  </div>
                {/each}
              {/if}

              <button
                class="atlas-chartink__add-key"
                type="button"
                disabled={nextKey() === null}
                onclick={() => addKey(group)}
              >
                + Add key
              </button>
            </section>
          {/each}
        </div>

        <button
          class="atlas-watchlist__button atlas-chartink__add-group"
          type="button"
          onclick={addGroup}
        >
          Add group
        </button>
      {/if}

      {#if error}<p class="atlas-watchlist__panel-error">{error}</p>{/if}
    </div>

    <div class="atlas-watchlist__form-actions">
      <button class="atlas-watchlist__button" type="button" disabled={saving} onclick={close}>
        Cancel
      </button>
      <button class="atlas-watchlist__button is-primary" type="submit" disabled={saving}>
        {saving ? "Saving…" : "Save groups"}
      </button>
    </div>
  </form>
</dialog>
