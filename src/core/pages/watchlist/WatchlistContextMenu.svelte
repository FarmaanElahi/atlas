<script lang="ts">
  import { onMount, tick } from "svelte";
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
    onRemoveFromList: (listId: string) => Promise<void>;
    onFocus: () => void;
    onAddSymbol: () => void;
    onCreateList: () => void;
    onAddSection: () => void;
    onDelete: () => void;
    onClose: () => void;
    showManagementActions?: boolean;
  }

  let {
    symbol,
    x,
    y,
    lists,
    activeId,
    onAddToList,
    onRemoveFromList,
    onFocus,
    onAddSymbol,
    onCreateList,
    onAddSection,
    onDelete,
    onClose,
    showManagementActions = true,
  }: Props = $props();

  let menu = $state<HTMLDivElement>();
  let flyout = $state<HTMLDivElement>();
  let flyoutTop = $state(-8);
  let listsOpen = $state(false);
  let currentColor = $state<ColorName | null>(null);
  let busy = $state(false);
  let left = $state(0);
  let top = $state(0);

  let hostLists = $derived(Object.values(lists).filter((list) => list.kind === "host"));
  let shortName = $derived(symbol.split(":").at(-1)?.trim() || symbol);

  onMount(() => {
    left = Math.max(4, Math.min(x, window.innerWidth - 330));
    top = Math.max(4, Math.min(y, window.innerHeight - 320));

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
      currentColor = color;
      onClose();
    } catch (error) {
      console.warn("[atlas:watchlist] Could not change symbol flag", error);
    } finally {
      busy = false;
    }
  }

  async function toggleList(list: ListSummary): Promise<void> {
    if (busy) return;

    busy = true;
    try {
      if (isAdded(list)) await onRemoveFromList(list.id);
      else await onAddToList(list.id);
    } catch (error) {
      console.warn("[atlas:watchlist] Could not update symbol list membership", error);
    } finally {
      busy = false;
    }
  }

  async function toggleLists(): Promise<void> {
    if (listsOpen) {
      listsOpen = false;
      return;
    }

    flyoutTop = -8;
    listsOpen = true;
    await tick();

    const rect = flyout?.getBoundingClientRect();
    if (!rect) return;
    const overflow = rect.bottom - (window.innerHeight - 8);
    if (overflow > 0) flyoutTop -= overflow;
  }

  function focusSymbol(): void {
    onFocus();
    onClose();
  }

  function addSymbol(): void {
    onAddSymbol();
    onClose();
  }

  function createList(): void {
    onCreateList();
    onClose();
  }

  function addSection(): void {
    onAddSection();
    onClose();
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
  <div class="atlas-watchlist__context-flag">
    <div class="atlas-watchlist__context-title">
      <span>Flag/Unflag {shortName}</span>
      <svg class="atlas-watchlist__context-shortcut" viewBox="0 0 18 18" aria-hidden="true">
        <rect
          x="2.5"
          y="4"
          width="13"
          height="10"
          rx="2"
          fill="none"
          stroke="currentColor"
          stroke-width="1.2"
        ></rect>
        <path
          d="M5.5 8h7M5.5 11h4"
          fill="none"
          stroke="currentColor"
          stroke-width="1.2"
          stroke-linecap="round"
        ></path>
      </svg>
    </div>

    <div class="atlas-watchlist__context-colors" role="group" aria-label="Flag colors">
      {#each COLOR_NAMES as color (color)}
        <button
          class="atlas-watchlist__context-swatch"
          class:is-selected={currentColor === color}
          type="button"
          role="menuitemradio"
          aria-checked={currentColor === color}
          aria-label={`${color} flag`}
          title={color}
          disabled={busy}
          style:--atlas-swatch={COLOR_HEX[color]}
          onclick={() => void setColor(color)}
        ></button>
      {/each}
    </div>
  </div>

  <button
    class="atlas-watchlist__context-item atlas-watchlist__context-unflag"
    type="button"
    role="menuitem"
    disabled={!currentColor || busy}
    onclick={() => void setColor(null)}
  >
    Unflag {shortName}
  </button>

  <div class="atlas-watchlist__context-divider"></div>

  <div class="atlas-watchlist__context-submenu-wrap">
    <button
      class="atlas-watchlist__context-item"
      type="button"
      role="menuitem"
      aria-expanded={listsOpen}
      onclick={() => void toggleLists()}
    >
      <svg class="atlas-watchlist__context-icon" viewBox="0 0 18 18" aria-hidden="true">
        <path
          d="M3 4h8M3 8h8M3 12h5"
          fill="none"
          stroke="currentColor"
          stroke-width="1.2"
          stroke-linecap="round"
        ></path>
        <path
          d="M12.5 10v6M9.5 13h6"
          fill="none"
          stroke="currentColor"
          stroke-width="1.2"
          stroke-linecap="round"
        ></path>
      </svg>
      <span class="atlas-watchlist__context-label">Add {shortName} to watchlist</span>
      <svg class="atlas-watchlist__context-chevron" viewBox="0 0 12 12" aria-hidden="true">
        <path
          d="m4.5 3 3 3-3 3"
          fill="none"
          stroke="currentColor"
          stroke-width="1.3"
          stroke-linecap="round"
          stroke-linejoin="round"
        ></path>
      </svg>
    </button>

    {#if listsOpen}
      <div
        class="atlas-watchlist__context-flyout"
        role="menu"
        aria-label="Add symbol to watchlist"
        bind:this={flyout}
        style:top={`${flyoutTop}px`}
      >
        <div class="atlas-watchlist__context-checks">
          {#each hostLists as list (list.id)}
            <label class="atlas-watchlist__context-check" class:is-current={list.id === activeId}>
              <input
                type="checkbox"
                checked={isAdded(list)}
                disabled={busy}
                onchange={() => void toggleList(list)}
              />
              <span>{list.title}</span>
            </label>
          {/each}
        </div>

        <div class="atlas-watchlist__context-divider"></div>

        <button
          class="atlas-watchlist__context-item"
          type="button"
          role="menuitem"
          disabled={busy}
          onclick={focusSymbol}
        >
          <svg class="atlas-watchlist__context-icon" viewBox="0 0 18 18" aria-hidden="true">
            <path
              d="M10.2 1.8 4 9.2h4.1L7 16.2l6.8-8.8H9.6l.6-5.6Z"
              fill="none"
              stroke="currentColor"
              stroke-width="1.2"
              stroke-linejoin="round"
            ></path>
          </svg>
          <span class="atlas-watchlist__context-label">Focus</span>
        </button>

        <div class="atlas-watchlist__context-divider"></div>

        <button
          class="atlas-watchlist__context-item"
          type="button"
          role="menuitem"
          disabled={busy}
          onclick={createList}
        >
          <svg class="atlas-watchlist__context-icon" viewBox="0 0 18 18" aria-hidden="true">
            <path
              d="M9 3.5v11M3.5 9h11"
              fill="none"
              stroke="currentColor"
              stroke-width="1.2"
              stroke-linecap="round"
            ></path>
          </svg>
          <span class="atlas-watchlist__context-label">Create new list…</span>
        </button>
      </div>
    {/if}
  </div>

  {#if showManagementActions}
    <div class="atlas-watchlist__context-divider"></div>

    <button
      class="atlas-watchlist__context-item"
      type="button"
      role="menuitem"
      disabled={busy}
      onclick={addSection}
    >
      <svg class="atlas-watchlist__context-icon" viewBox="0 0 18 18" aria-hidden="true">
        <path
          d="M3 4h9M3 8h9M3 12h5"
          fill="none"
          stroke="currentColor"
          stroke-width="1.2"
          stroke-linecap="round"
        ></path>
        <path
          d="M12.5 10v6M9.5 13h6"
          fill="none"
          stroke="currentColor"
          stroke-width="1.2"
          stroke-linecap="round"
        ></path>
      </svg>
      <span class="atlas-watchlist__context-label">Add a section</span>
    </button>

    <button class="atlas-watchlist__context-item" type="button" role="menuitem" onclick={addSymbol}>
      <svg class="atlas-watchlist__context-icon" viewBox="0 0 18 18" aria-hidden="true">
        <path
          d="M9 3v12M3 9h12"
          fill="none"
          stroke="currentColor"
          stroke-width="1.2"
          stroke-linecap="round"
        ></path>
      </svg>
      <span class="atlas-watchlist__context-label">Add symbol</span>
    </button>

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
      <svg class="atlas-watchlist__context-icon" viewBox="0 0 18 18" aria-hidden="true">
        <path
          d="M4 5.2h10M6.7 5.2V3.8h4.6v1.4M5.7 5.2l.6 9h5.4l.6-9M7.8 8v3.8M10.2 8v3.8"
          fill="none"
          stroke="currentColor"
          stroke-width="1.2"
          stroke-linecap="round"
          stroke-linejoin="round"
        ></path>
      </svg>
      <span class="atlas-watchlist__context-label">Delete {shortName}</span>
    </button>
  {/if}
</div>
