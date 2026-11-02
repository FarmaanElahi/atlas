<script lang="ts">
  import { tick } from "svelte";
  import type {
    WatchList,
    WatchlistColumnKey,
    WatchlistColumnVisibility,
  } from "@atlas/core/lib/watchlist/watchlist";

  interface Props {
    title: string;
    lists: Awaited<ReturnType<WatchList["getAllLists"]>>;
    activeId: string | null;
    favorites: string[];
    menuOpen: boolean;
    overflowOpen: boolean;
    columns: WatchlistColumnVisibility;
    disabled: boolean;
    addSymbolDisabled: boolean;
    onToggle: () => void;
    onToggleOverflow: () => void;
    onToggleColumn: (column: WatchlistColumnKey) => void;
    onSelect: (id: string) => void;
    onToggleFavorite: (id: string) => void;
    onAddSymbol: () => void;
    onAddList: () => void;
    onAddCombo: () => void;
    onAddSection: () => void;
    onRenameList: () => void;
    onDeleteList: () => void;
    onEditCombo: () => void;
    onDeleteCombo: () => void;
    onClose: (restoreFocus?: boolean) => void;
  }

  let {
    title,
    lists,
    activeId,
    favorites,
    menuOpen,
    overflowOpen,
    columns,
    disabled,
    addSymbolDisabled,
    onToggle,
    onToggleOverflow,
    onToggleColumn,
    onSelect,
    onToggleFavorite,
    onAddSymbol,
    onAddList,
    onAddCombo,
    onAddSection,
    onRenameList,
    onDeleteList,
    onEditCombo,
    onDeleteCombo,
    onClose,
  }: Props = $props();

  const columnOptions = [
    { key: "last", label: "Last" },
    { key: "change", label: "Change" },
    { key: "changePercent", label: "Change %" },
    { key: "turnover", label: "Turnover" },
  ] as const;

  let trigger: HTMLButtonElement;
  let menu = $state<HTMLDivElement>();
  let overflowMenu = $state<HTMLDivElement>();
  let activeList = $derived(activeId ? lists[activeId] : undefined);

  $effect(() => {
    if (!menuOpen) return;

    let cancelled = false;
    void tick().then(() => {
      if (cancelled || !menuOpen) return;
      const active = menu?.querySelector<HTMLButtonElement>('[aria-current="true"]');
      const first = menu?.querySelector<HTMLButtonElement>(".atlas-watchlist__menu-item");
      (active ?? first)?.focus();
    });

    return () => {
      cancelled = true;
    };
  });

  $effect(() => {
    if (!overflowOpen) return;

    let cancelled = false;
    void tick().then(() => {
      if (cancelled || !overflowOpen) return;
      overflowMenu?.querySelector<HTMLButtonElement>(".atlas-watchlist__overflow-item")?.focus();
    });

    return () => {
      cancelled = true;
    };
  });

  function onMenuKeydown(event: KeyboardEvent): void {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onClose(true);
      return;
    }

    if (event.key === "Tab") {
      onClose(true);
      return;
    }

    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;

    const items = [
      ...(menu?.querySelectorAll<HTMLButtonElement>(".atlas-watchlist__menu-item") ?? []),
    ];
    if (!items.length) return;

    const document = (event.currentTarget as HTMLElement).ownerDocument;
    const current = items.indexOf(document.activeElement as HTMLButtonElement);
    let next = current;

    if (event.key === "ArrowDown") next = current < 0 ? 0 : Math.min(current + 1, items.length - 1);
    else if (event.key === "ArrowUp") next = current <= 0 ? 0 : current - 1;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = items.length - 1;

    event.preventDefault();
    event.stopPropagation();
    items[next]?.focus();
  }

  function selectList(id: string): void {
    onSelect(id);
    trigger?.focus();
  }
</script>

<header class="atlas-watchlist__header">
  <div class="atlas-watchlist__switcher">
    <button
      class="atlas-watchlist__switcher-button"
      type="button"
      aria-haspopup="menu"
      aria-expanded={menuOpen}
      aria-controls="atlas-watchlist-menu"
      bind:this={trigger}
      {disabled}
      onclick={onToggle}
    >
      <span class="atlas-watchlist__switcher-title">{title}</span>
      <svg
        class="atlas-watchlist__chevron"
        class:is-open={menuOpen}
        viewBox="0 0 12 12"
        aria-hidden="true"
      >
        <path
          d="M3 4.5 6 7.5 9 4.5"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        ></path>
      </svg>
    </button>

    {#if menuOpen}
      <div
        class="atlas-watchlist__menu"
        id="atlas-watchlist-menu"
        role="menu"
        aria-label="Watchlists"
        tabindex="-1"
        bind:this={menu}
        onkeydown={onMenuKeydown}
      >
        {#each Object.entries(lists) as [id, list] (id)}
          {@const favorite = favorites.includes(id)}
          <div class="atlas-watchlist__menu-row" class:is-active={id === activeId} role="none">
            <button
              class="atlas-watchlist__menu-item"
              class:is-active={id === activeId}
              type="button"
              role="menuitem"
              aria-current={id === activeId ? "true" : undefined}
              onclick={() => selectList(id)}
            >
              <span class="atlas-watchlist__menu-title">{list.title ?? id}</span>
              {#if id === activeId}
                <svg class="atlas-watchlist__check" viewBox="0 0 12 12" aria-hidden="true">
                  <path
                    d="M2.5 6.5 5 9l4.5-6"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.5"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  ></path>
                </svg>
              {/if}
            </button>
            <button
              class="atlas-watchlist__favorite-toggle"
              class:is-favorite={favorite}
              type="button"
              tabindex="-1"
              aria-label={favorite
                ? `Remove ${list.title ?? id} from favorites`
                : `Add ${list.title ?? id} to favorites`}
              aria-pressed={favorite}
              title={favorite ? "Remove from favorites" : "Add to favorites"}
              onclick={(event) => {
                event.stopPropagation();
                onToggleFavorite(id);
              }}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d="M12 3.2l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8L12 3.2Z"
                  fill={favorite ? "currentColor" : "none"}
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linejoin="round"
                ></path>
              </svg>
            </button>
          </div>
        {/each}
      </div>
    {/if}
  </div>

  <div class="atlas-watchlist__header-actions">
    <button
      class="atlas-watchlist__header-action"
      type="button"
      title={addSymbolDisabled ? "Combos are read-only" : "Add symbol"}
      aria-label={addSymbolDisabled ? "Combos are read-only" : "Add symbol"}
      disabled={addSymbolDisabled}
      onclick={onAddSymbol}
    >
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path
          d="M8 3v10M3 8h10"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
        ></path>
      </svg>
    </button>
    <div class="atlas-watchlist__overflow">
      <button
        class="atlas-watchlist__header-action atlas-watchlist__overflow-button"
        type="button"
        title="More watchlist actions"
        aria-label="More watchlist actions"
        aria-haspopup="menu"
        aria-expanded={overflowOpen}
        onclick={onToggleOverflow}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="3.2" cy="8" r="1.25" fill="currentColor"></circle>
          <circle cx="8" cy="8" r="1.25" fill="currentColor"></circle>
          <circle cx="12.8" cy="8" r="1.25" fill="currentColor"></circle>
        </svg>
      </button>

      {#if overflowOpen}
        <div
          class="atlas-watchlist__overflow-menu"
          role="menu"
          aria-label="Watchlist actions"
          bind:this={overflowMenu}
        >
          <button
            class="atlas-watchlist__menu-item atlas-watchlist__overflow-item"
            type="button"
            role="menuitem"
            onclick={onAddList}
          >
            Add new list
          </button>
          <button
            class="atlas-watchlist__menu-item atlas-watchlist__overflow-item"
            type="button"
            role="menuitem"
            onclick={onAddCombo}
          >
            Add combo list
          </button>
          {#if activeList?.kind === "host"}
            <button
              class="atlas-watchlist__menu-item atlas-watchlist__overflow-item"
              type="button"
              role="menuitem"
              onclick={onAddSection}
            >
              Add section
            </button>
          {/if}
          {#if activeList}
            <div class="atlas-watchlist__menu-divider"></div>
            {#if activeList.kind === "host"}
              <button
                class="atlas-watchlist__menu-item atlas-watchlist__overflow-item"
                type="button"
                role="menuitem"
                onclick={onRenameList}
              >
                Rename list
              </button>
              <button
                class="atlas-watchlist__menu-item atlas-watchlist__overflow-item is-danger"
                type="button"
                role="menuitem"
                onclick={onDeleteList}
              >
                Delete list
              </button>
            {:else}
              <button
                class="atlas-watchlist__menu-item atlas-watchlist__overflow-item"
                type="button"
                role="menuitem"
                onclick={onEditCombo}
              >
                Edit combo
              </button>
              <button
                class="atlas-watchlist__menu-item atlas-watchlist__overflow-item is-danger"
                type="button"
                role="menuitem"
                onclick={onDeleteCombo}
              >
                Delete combo
              </button>
            {/if}
          {/if}
          <div class="atlas-watchlist__menu-divider"></div>
          <span class="atlas-watchlist__menu-label">Show columns</span>
          {#each columnOptions as column (column.key)}
            <button
              class="atlas-watchlist__menu-item atlas-watchlist__overflow-item"
              type="button"
              role="menuitemcheckbox"
              aria-checked={columns[column.key]}
              onclick={() => onToggleColumn(column.key)}
            >
              <span>{column.label}</span>
              {#if columns[column.key]}
                <svg class="atlas-watchlist__check" viewBox="0 0 12 12" aria-hidden="true">
                  <path
                    d="M2.5 6.5 5 9l4.5-6"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.5"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  ></path>
                </svg>
              {/if}
            </button>
          {/each}
        </div>
      {/if}
    </div>
  </div>
</header>
