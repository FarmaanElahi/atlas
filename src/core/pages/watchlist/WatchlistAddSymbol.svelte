<script lang="ts">
  import { onMount } from "svelte";
  import type { SearchSymbolResultItem } from "@atlas/types/chart";

  interface Props {
    onAdded: () => void;
    onFocus: (symbol: string) => Promise<void>;
    onClose: () => void;
  }

  let { onAdded, onFocus, onClose }: Props = $props();

  let dialog = $state<HTMLDialogElement>();
  let input = $state<HTMLInputElement>();
  let query = $state("");
  let results = $state<SearchSymbolResultItem[]>([]);
  let searching = $state(false);
  let adding = $state<string | null>(null);
  let focusing = $state<string | null>(null);
  let error = $state("");
  let searched = $state(false);
  let searchTimer: ReturnType<typeof setTimeout> | undefined;
  let searchGeneration = 0;

  onMount(() => {
    dialog?.showModal();
    input?.focus();

    return () => {
      if (searchTimer) clearTimeout(searchTimer);
    };
  });

  function onInput(event: Event): void {
    query = (event.currentTarget as HTMLInputElement).value;
    scheduleSearch();
  }

  function scheduleSearch(): void {
    searchGeneration += 1;
    if (searchTimer) clearTimeout(searchTimer);

    const value = query.trim();
    if (!value) {
      results = [];
      error = "";
      searched = false;
      searching = false;
      return;
    }

    // Autocomplete is intentionally debounced; this is a one-shot timer.
    searchTimer = setTimeout(() => void runSearch(value), 250);
  }

  async function runSearch(value = query.trim()): Promise<void> {
    if (!value) return;

    if (searchTimer) {
      clearTimeout(searchTimer);
      searchTimer = undefined;
    }

    const symbols = window.atlasSymbols;
    if (!symbols) {
      error = "Symbols API is not available.";
      return;
    }

    const generation = ++searchGeneration;
    searching = true;
    error = "";
    searched = true;

    try {
      const next = await symbols.search(value);
      if (generation !== searchGeneration) return;
      results = next;
    } catch (reason) {
      if (generation !== searchGeneration) return;
      results = [];
      error = reason instanceof Error ? reason.message : "Could not search symbols.";
    } finally {
      if (generation === searchGeneration) searching = false;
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
      closeDialog();
    } catch (reason) {
      error = reason instanceof Error ? reason.message : "Could not add the symbol.";
    } finally {
      adding = null;
    }
  }

  async function focus(result: SearchSymbolResultItem): Promise<void> {
    const symbol = result.ticker ?? result.symbol;
    focusing = symbol;

    try {
      await onFocus(symbol);
    } catch (reason) {
      error = reason instanceof Error ? reason.message : "Could not focus the symbol.";
    } finally {
      focusing = null;
    }
  }

  function closeDialog(): void {
    dialog?.close();
    onClose();
  }

  function label(result: SearchSymbolResultItem): string {
    return result.name ?? result.full_name ?? result.symbol;
  }
</script>

<dialog
  class="atlas-watchlist__dialog"
  bind:this={dialog}
  oncancel={(event) => {
    event.preventDefault();
    closeDialog();
  }}
>
  <div class="atlas-watchlist__dialog-body">
    <div class="atlas-watchlist__panel-header">
      <span>Add symbol</span>
      <button
        class="atlas-watchlist__panel-close"
        type="button"
        aria-label="Close add symbol"
        onclick={closeDialog}
      >
        ×
      </button>
    </div>

    <form
      class="atlas-watchlist__search"
      onsubmit={(event) => {
        event.preventDefault();
        void runSearch();
      }}
    >
      <input
        class="atlas-input"
        bind:this={input}
        value={query}
        oninput={onInput}
        type="search"
        placeholder="Search symbols"
        aria-label="Search symbols"
        autocomplete="off"
      />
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
          <div class="atlas-watchlist__result-row">
            <button
              class="atlas-watchlist__result"
              type="button"
              disabled={adding !== null || focusing !== null}
              onclick={() => void add(result)}
            >
              <span class="atlas-watchlist__result-name">{label(result)}</span>
              <span class="atlas-watchlist__result-meta">
                {result.exchange ?? ""}
                {#if adding === (result.ticker ?? result.symbol)}· Adding…{/if}
              </span>
            </button>
            <button
              class="atlas-watchlist__result-focus"
              type="button"
              title="Focus in watchlist"
              aria-label={`Focus ${label(result)} in watchlist`}
              disabled={adding !== null || focusing !== null}
              onclick={() => void focus(result)}
            >
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <circle cx="8" cy="8" r="2.6" fill="none" stroke="currentColor" stroke-width="1.2"
                ></circle>
                <path
                  d="M8 1.5v3M8 11.5v3M1.5 8h3M11.5 8h3"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.2"
                  stroke-linecap="round"
                ></path>
              </svg>
            </button>
          </div>
        {/each}
      </div>
    {/if}
  </div>
</dialog>
