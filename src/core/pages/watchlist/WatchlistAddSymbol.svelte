<script lang="ts">
  import { onMount } from "svelte";
  import type { SearchSymbolResultItem } from "@atlas/types/chart";

  interface Props {
    onAdded: () => void;
    onClose: () => void;
  }

  let { onAdded, onClose }: Props = $props();

  let input = $state<HTMLInputElement>();
  let query = $state("");
  let results = $state<SearchSymbolResultItem[]>([]);
  let searching = $state(false);
  let adding = $state<string | null>(null);
  let error = $state("");
  let searched = $state(false);

  onMount(() => {
    input?.focus();
    const document = input?.ownerDocument;
    if (!document) return;

    const onKeydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeydown);
    return () => document.removeEventListener("keydown", onKeydown);
  });

  async function search(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const value = query.trim();
    if (!value) return;

    const symbols = window.atlasSymbols;
    if (!symbols) {
      error = "Symbols API is not available.";
      return;
    }

    searching = true;
    error = "";
    searched = true;

    try {
      results = await symbols.search(value);
    } catch (reason) {
      results = [];
      error = reason instanceof Error ? reason.message : "Could not search symbols.";
    } finally {
      searching = false;
    }
  }

  async function add(result: SearchSymbolResultItem): Promise<void> {
    const watchlist = window.atlasWatchlist;
    if (!watchlist) {
      error = "Watchlist API is not available.";
      return;
    }

    const symbol = result.ticker ?? result.symbol;
    adding = symbol;

    try {
      const added = await watchlist.addSymbol(symbol);
      if (!added) {
        error = "That symbol is already in the active list.";
        return;
      }

      onAdded();
      onClose();
    } catch (reason) {
      error = reason instanceof Error ? reason.message : "Could not add the symbol.";
    } finally {
      adding = null;
    }
  }

  function label(result: SearchSymbolResultItem): string {
    return result.name ?? result.full_name ?? result.symbol;
  }
</script>

<div class="atlas-watchlist__panel" role="dialog" aria-label="Add symbol">
  <div class="atlas-watchlist__panel-header">
    <span>Add symbol</span>
    <button
      class="atlas-watchlist__panel-close"
      type="button"
      aria-label="Close add symbol"
      onclick={onClose}
    >
      ×
    </button>
  </div>

  <form class="atlas-watchlist__search" onsubmit={search}>
    <input
      class="atlas-input"
      bind:this={input}
      bind:value={query}
      type="search"
      placeholder="Search symbols"
      aria-label="Search symbols"
    />
    <button class="atlas-watchlist__search-button" type="submit" disabled={searching}>
      {searching ? "Searching…" : "Search"}
    </button>
  </form>

  {#if error}
    <div class="atlas-watchlist__panel-error">{error}</div>
  {:else if searching}
    <div class="atlas-watchlist__panel-state">Searching…</div>
  {:else if searched && results.length === 0}
    <div class="atlas-watchlist__panel-state">No matching symbols.</div>
  {/if}

  {#if results.length}
    <div class="atlas-watchlist__results">
      {#each results.slice(0, 30) as result (result.ticker ?? result.symbol)}
        <button
          class="atlas-watchlist__result"
          type="button"
          disabled={adding !== null}
          onclick={() => void add(result)}
        >
          <span class="atlas-watchlist__result-name">{label(result)}</span>
          <span class="atlas-watchlist__result-meta">
            {result.exchange ?? ""}
            {#if adding === (result.ticker ?? result.symbol)}· Adding…{/if}
          </span>
        </button>
      {/each}
    </div>
  {/if}
</div>
