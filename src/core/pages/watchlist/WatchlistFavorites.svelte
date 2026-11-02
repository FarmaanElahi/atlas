<script lang="ts">
  import ColorRibbon from "@atlas/core/components/color-ribbon/ColorRibbon.svelte";
  import type { WatchList } from "@atlas/core/lib/watchlist/watchlist";

  interface Props {
    lists: Awaited<ReturnType<WatchList["getAllLists"]>>;
    favorites: string[];
    activeId: string | null;
    onSelect: (id: string) => void;
  }

  let { lists, favorites, activeId, onSelect }: Props = $props();

  let favoriteLists = $derived(
    favorites.map((id) => lists[id]).filter((list): list is NonNullable<typeof list> => !!list),
  );

  function initial(title: string): string {
    return (Array.from(title.trim())[0] ?? "?").toUpperCase();
  }
</script>

{#if favoriteLists.length}
  <div class="atlas-watchlist__favorites" role="list" aria-label="Favorite watchlists">
    {#each favoriteLists as list (list.id)}
      <button
        class="atlas-watchlist__favorite"
        class:is-active={list.id === activeId}
        type="button"
        title={list.title}
        onclick={() => onSelect(list.id)}
      >
        <span class="atlas-watchlist__favorite-icon" class:has-color={!!list.color}>
          {#if list.color}
            <ColorRibbon color={list.color} />
          {:else}
            <span class="atlas-watchlist__favorite-initial" aria-hidden="true">
              {initial(list.title)}
            </span>
          {/if}
        </span>
        <span class="atlas-watchlist__favorite-title">{list.title}</span>
      </button>
    {/each}
  </div>
{/if}
