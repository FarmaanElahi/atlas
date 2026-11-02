<script lang="ts">
  import { tick } from "svelte";
  import type { WatchList } from "@atlas/core/lib/watchlist/watchlist";

  interface Props {
    title: string;
    lists: Awaited<ReturnType<WatchList["getAllLists"]>>;
    activeId: string | null;
    favorites: string[];
    menuOpen: boolean;
    disabled: boolean;
    addSymbolDisabled: boolean;
    onToggle: () => void;
    onSelect: (id: string) => void;
    onToggleFavorite: (id: string) => void;
    onAddSymbol: () => void;
    onOpenSettings: () => void;
    onClose: (restoreFocus?: boolean) => void;
  }

  let {
    title,
    lists,
    activeId,
    favorites,
    menuOpen,
    disabled,
    addSymbolDisabled,
    onToggle,
    onSelect,
    onToggleFavorite,
    onAddSymbol,
    onOpenSettings,
    onClose,
  }: Props = $props();

  let trigger: HTMLButtonElement;
  let menu = $state<HTMLDivElement>();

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
    <button
      class="atlas-watchlist__header-action"
      type="button"
      title="Watchlist settings"
      aria-label="Watchlist settings"
      onclick={onOpenSettings}
    >
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path
          d="M2 4h12M2 8h12M2 12h12"
          fill="none"
          stroke="currentColor"
          stroke-width="1.3"
          stroke-linecap="round"
        ></path>
        <circle
          cx="6"
          cy="4"
          r="1.4"
          fill="var(--atlas-bg)"
          stroke="currentColor"
          stroke-width="1.2"
        ></circle>
        <circle
          cx="10"
          cy="8"
          r="1.4"
          fill="var(--atlas-bg)"
          stroke="currentColor"
          stroke-width="1.2"
        ></circle>
        <circle
          cx="7"
          cy="12"
          r="1.4"
          fill="var(--atlas-bg)"
          stroke="currentColor"
          stroke-width="1.2"
        ></circle>
      </svg>
    </button>
  </div>
</header>
