<script lang="ts">
  import type { ListSummary } from "../../../../types/watchlist";

  interface Props {
    title: string;
    lists: Record<string, ListSummary>;
    activeId: string | null;
    menuOpen: boolean;
    disabled: boolean;
    onToggle: () => void;
    onSelect: (id: string) => void;
  }

  let { title, lists, activeId, menuOpen, disabled, onToggle, onSelect }: Props = $props();
</script>

<header class="atlas-watchlist__header">
  <div class="atlas-watchlist__switcher">
    <button
      class="atlas-watchlist__switcher-button"
      type="button"
      aria-haspopup="listbox"
      aria-expanded={menuOpen}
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
      <div class="atlas-watchlist__menu" role="listbox" aria-label="Watchlists">
        {#each Object.values(lists) as list (list.id)}
          <button
            class="atlas-watchlist__menu-item"
            class:is-active={list.id === activeId}
            type="button"
            role="option"
            aria-selected={list.id === activeId}
            onclick={() => onSelect(list.id)}
          >
            <span class="atlas-watchlist__menu-title">{list.title}</span>
            {#if list.id === activeId}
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
</header>
