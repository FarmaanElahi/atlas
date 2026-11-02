<script lang="ts">
  import { onMount } from "svelte";
  import {
    COLOR_NAMES,
    type ColorName,
    type ListSummary,
  } from "@atlas/core/lib/watchlist/watchlist";
  import { COLOR_HEX } from "@atlas/core/components/color-ribbon/colors";

  interface Props {
    symbol: string;
    x: number;
    y: number;
    lists: Record<string, ListSummary>;
    activeId: string | null;
    onAddToList: (listId: string) => Promise<void>;
    onDelete: () => void;
    onClose: () => void;
  }

  let { symbol, x, y, lists, activeId, onAddToList, onDelete, onClose }: Props = $props();

  let menu = $state<HTMLDivElement>();
  let flagOpen = $state(false);
  let listsOpen = $state(false);
  let currentColor = $state<ColorName | null>(null);
  let busy = $state(false);
  let left = $state(0);
  let top = $state(0);

  let hostLists = $derived(Object.values(lists).filter((list) => list.kind === "host"));

  onMount(() => {
    left = Math.max(4, Math.min(x, window.innerWidth - 236));
    top = Math.max(4, Math.min(y, window.innerHeight - 220));

    const document = menu?.ownerDocument;
    if (!document) return;

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (menu?.contains(target)) return;
      onClose();
    };
    const onKeydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeydown);

    void window.atlasWatchlist
      ?.getSymbolColor(symbol)
      .then((color) => (currentColor = color))
      .catch(() => (currentColor = null));

    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeydown);
    };
  });

  function isAdded(list: ListSummary): boolean {
    return list.symbols?.includes(symbol) ?? false;
  }

  async function setColor(color: ColorName | null): Promise<void> {
    const watchlist = window.atlasWatchlist;
    if (!watchlist || busy) return;

    busy = true;
    try {
      await watchlist.setSymbolColor(symbol, color);
      if (color) await watchlist.setLastColor(color);
      onClose();
    } catch (error) {
      console.warn("[atlas:watchlist] Could not change symbol flag", error);
    } finally {
      busy = false;
    }
  }

  async function addToList(listId: string): Promise<void> {
    if (busy) return;

    busy = true;
    try {
      await onAddToList(listId);
      onClose();
    } catch (error) {
      console.warn("[atlas:watchlist] Could not add symbol to list", error);
    } finally {
      busy = false;
    }
  }
</script>

<div
  class="atlas-watchlist__context"
  role="menu"
  aria-label={`Symbol actions for ${symbol}`}
  bind:this={menu}
  style:left={`${left}px`}
  style:top={`${top}px`}
>
  <button
    class="atlas-watchlist__context-item"
    type="button"
    role="menuitem"
    aria-expanded={flagOpen}
    onclick={() => {
      flagOpen = !flagOpen;
      listsOpen = false;
    }}
  >
    <span class="atlas-watchlist__context-label">
      {#if currentColor}
        <span class="atlas-watchlist__context-dot" style:background={COLOR_HEX[currentColor]}
        ></span>
      {/if}
      Flag
    </span>
    <span class="atlas-watchlist__context-chevron">›</span>
  </button>

  {#if flagOpen}
    <div class="atlas-watchlist__context-submenu">
      {#each COLOR_NAMES as color (color)}
        <button
          class="atlas-watchlist__context-item"
          type="button"
          role="menuitemradio"
          aria-checked={currentColor === color}
          disabled={busy}
          onclick={() => void setColor(color)}
        >
          <span class="atlas-watchlist__context-dot" style:background={COLOR_HEX[color]}></span>
          <span class="atlas-watchlist__context-label">{color}</span>
          {#if currentColor === color}<span class="atlas-watchlist__context-check">✓</span>{/if}
        </button>
      {/each}
      {#if currentColor}
        <button
          class="atlas-watchlist__context-item"
          type="button"
          role="menuitem"
          disabled={busy}
          onclick={() => void setColor(null)}
        >
          Remove flag
        </button>
      {/if}
    </div>
  {/if}

  <button
    class="atlas-watchlist__context-item"
    type="button"
    role="menuitem"
    aria-expanded={listsOpen}
    onclick={() => {
      listsOpen = !listsOpen;
      flagOpen = false;
    }}
  >
    <span class="atlas-watchlist__context-label">Add to a watch list</span>
    <span class="atlas-watchlist__context-chevron">›</span>
  </button>

  {#if listsOpen}
    <div class="atlas-watchlist__context-submenu atlas-watchlist__context-list-menu">
      {#each hostLists as list (list.id)}
        <button
          class="atlas-watchlist__context-item"
          class:is-current={list.id === activeId}
          type="button"
          role="menuitem"
          disabled={busy || isAdded(list)}
          onclick={() => void addToList(list.id)}
        >
          <span class="atlas-watchlist__context-label">
            {#if list.color}
              <span class="atlas-watchlist__context-dot" style:background={COLOR_HEX[list.color]}
              ></span>
            {/if}
            {list.title}
          </span>
          {#if isAdded(list)}<span class="atlas-watchlist__context-check">✓</span>{/if}
        </button>
      {/each}
    </div>
  {/if}

  <div class="atlas-watchlist__context-divider"></div>

  <button
    class="atlas-watchlist__context-item is-danger"
    type="button"
    role="menuitem"
    disabled={busy}
    onclick={() => {
      onDelete();
      onClose();
    }}
  >
    Delete
  </button>
</div>
