<script lang="ts">
  import { tick } from "svelte";
  import { Avatar, AvatarFallback, AvatarImage } from "@ui-sdk/svelte/avatar";
  import { Button } from "@ui-sdk/svelte/button";
  import { useAsyncOptions } from "@ui-sdk/svelte/async-options";
  import {
    Dialog,
    DialogBackdrop,
    DialogClose,
    DialogContent,
    DialogTitle,
  } from "@ui-sdk/svelte/dialog";
  import { Input } from "@ui-sdk/svelte/input";
  import SymbolColorRibbon from "@atlas/core/components/color-ribbon/SymbolColorRibbon.svelte";
  import type { ColorName } from "@atlas/core/lib/watchlist/watchlist";
  import type { SearchSymbolResultItem } from "@atlas/types/chart";

  interface Props {
    listId: string | null;
    colors?: ReadonlyMap<string, ColorName>;
    existingSymbols: string[];
    onAdded: (symbol: string) => void;
    onRemoved: (symbol: string) => void;
    onFocus: (symbol: string) => Promise<void>;
    onClose: () => void;
  }

  let {
    listId,
    colors = new Map(),
    existingSymbols,
    onAdded,
    onRemoved,
    onFocus,
    onClose,
  }: Props = $props();

  let open = $state(true);
  let query = $state("");
  let selectedKey = $state<string | null>(null);
  let adding = $state<string | null>(null);
  let focusing = $state<string | null>(null);
  let removing = $state<string | null>(null);
  let addedSymbols = $state<string[]>([]);
  let removedSymbols = $state<string[]>([]);
  let error = $state("");
  let resultsBox = $state<HTMLDivElement>();

  const search = useAsyncOptions(
    async (value: string) => {
      const symbols = window.atlasSymbols;
      if (!symbols) throw new Error("Symbols API is not available.");
      return (await symbols.search(value)).slice(0, 30);
    },
    { debounce: 250, minLength: 1 },
  );

  let visibleResults = $derived(search.state.items);
  let searching = $derived(search.state.status === "loading");
  let searchFailed = $derived(search.state.status === "error");
  let selectedResult = $derived(
    visibleResults.find((result) => resultKey(result) === selectedKey) ?? visibleResults[0] ?? null,
  );

  $effect(() => {
    const value = query;
    selectedKey = null;
    search.setQuery(value);
  });

  async function add(result: SearchSymbolResultItem): Promise<void> {
    const watchlist = window.atlasWatchlist;
    if (!watchlist || !listId) {
      error = "Watchlist API is not available.";
      return;
    }

    const symbol = resultKey(result);
    adding = symbol;
    error = "";

    try {
      const added = await watchlist.addSymbolToList(listId, symbol);
      if (!added) {
        error = "That symbol is already in the active list.";
        return;
      }

      removedSymbols = removedSymbols.filter((item) => item !== symbol);
      addedSymbols = [...addedSymbols, symbol];
      onAdded(symbol);
    } catch (reason) {
      error = reason instanceof Error ? reason.message : "Could not add the symbol.";
    } finally {
      adding = null;
    }
  }

  async function remove(result: SearchSymbolResultItem): Promise<void> {
    const watchlist = window.atlasWatchlist;
    if (!watchlist || !listId) {
      error = "Watchlist API is not available.";
      return;
    }

    const symbol = resultKey(result);
    removing = symbol;
    error = "";

    try {
      const removed = await watchlist.removeSymbolFromList(listId, symbol);
      if (!removed) {
        error = "That symbol is not in the active list.";
        return;
      }

      removedSymbols = [...removedSymbols, symbol];
      addedSymbols = addedSymbols.filter((item) => item !== symbol);
      onRemoved(symbol);
    } catch (reason) {
      error = reason instanceof Error ? reason.message : "Could not remove the symbol.";
    } finally {
      removing = null;
    }
  }

  async function focus(result: SearchSymbolResultItem): Promise<void> {
    const symbol = resultKey(result);
    focusing = symbol;
    error = "";

    try {
      await onFocus(symbol);
    } catch (reason) {
      error = reason instanceof Error ? reason.message : "Could not focus the symbol.";
    } finally {
      focusing = null;
    }
  }

  function toggleSelected(): void {
    const result = selectedResult;
    if (!result || adding !== null || removing !== null || focusing !== null) return;

    if (isExisting(result)) void remove(result);
    else void add(result);
  }

  function onSearchKeydown(event: KeyboardEvent): void {
    if (event.key === "Enter") {
      if (!selectedResult) return;
      event.preventDefault();
      toggleSelected();
      return;
    }

    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    if (!visibleResults.length) return;

    event.preventDefault();
    const current = visibleResults.findIndex(
      (result) => resultKey(result) === resultKey(selectedResult ?? visibleResults[0]!),
    );
    const next =
      event.key === "ArrowDown"
        ? current < 0
          ? 0
          : (current + 1) % visibleResults.length
        : current <= 0
          ? visibleResults.length - 1
          : current - 1;
    const nextResult = visibleResults[next];
    if (!nextResult) return;
    selectedKey = resultKey(nextResult);

    void tick().then(() => {
      resultsBox
        ?.querySelector<HTMLElement>(".atlas-watchlist__result-row.is-selected")
        ?.scrollIntoView({ block: "nearest" });
    });
  }

  function resultKey(result: SearchSymbolResultItem): string {
    return result.ticker ?? result.symbol;
  }

  function label(result: SearchSymbolResultItem): string {
    return result.name ?? result.full_name ?? result.symbol;
  }

  function shortName(result: SearchSymbolResultItem): string {
    return result.Ticker_t ?? result.Sym_t ?? result.symbol.replace(/[-.](EQ|BE|SM|ST|BZ)$/i, "");
  }

  function logo(result: SearchSymbolResultItem): string | null {
    return result.logo_urls?.[0] ?? null;
  }

  function isExisting(result: SearchSymbolResultItem): boolean {
    const symbol = resultKey(result);
    const exists = existingSymbols.includes(symbol) || addedSymbols.includes(symbol);
    return exists && !removedSymbols.includes(symbol);
  }

  function initial(result: SearchSymbolResultItem): string {
    return (Array.from(label(result).trim())[0] ?? "?").toUpperCase();
  }
</script>

<Dialog
  bind:open
  modal
  onOpenChange={(next, details) => {
    if (!next && (adding || focusing || removing)) details.cancel();
  }}
  onOpenChangeComplete={(next) => {
    if (!next) onClose();
  }}
>
  <DialogBackdrop />
  <DialogContent
    aria-label="Add symbol"
    initialFocus="#atlas-add-symbol-search"
    class="atlas-watchlist__dialog"
  >
    <div class="atlas-watchlist__dialog-body">
      <div class="atlas-watchlist__panel-header">
        <DialogTitle>Add symbol</DialogTitle>
        <DialogClose class="atlas-watchlist__panel-close" aria-label="Close add symbol">
          ×
        </DialogClose>
      </div>

      <form
        class="atlas-watchlist__dialog-search"
        onsubmit={(event) => {
          event.preventDefault();
          toggleSelected();
        }}
      >
        <svg class="atlas-watchlist__dialog-search-icon" viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="6.5" cy="6.5" r="4.5" fill="none" stroke="currentColor" stroke-width="1.2"
          ></circle>
          <path
            d="m10 10 3.5 3.5"
            fill="none"
            stroke="currentColor"
            stroke-width="1.2"
            stroke-linecap="round"
          ></path>
        </svg>
        <Input
          id="atlas-add-symbol-search"
          bind:value={query}
          oninput={() => {
            if (error) error = "";
          }}
          onkeydown={onSearchKeydown}
          type="search"
          placeholder="Search"
          aria-label="Search symbols"
          autocomplete="off"
        />
      </form>

      <div class="atlas-watchlist__dialog-columns">
        <span>Symbol</span>
        <span>Description</span>
        <span></span>
      </div>

      {#if error}
        <div class="atlas-watchlist__dialog-message">{error}</div>
      {:else if searchFailed}
        <div class="atlas-watchlist__dialog-message">Could not search symbols.</div>
      {:else}
        <div class="atlas-watchlist__dialog-results" bind:this={resultsBox}>
          {#if searching && visibleResults.length === 0}
            <div class="atlas-watchlist__dialog-message">Searching…</div>
          {:else if visibleResults.length}
            {#each visibleResults as result (resultKey(result))}
              <div
                class="atlas-watchlist__result-row"
                class:is-selected={selectedResult !== null &&
                  resultKey(result) === resultKey(selectedResult)}
                data-result-key={resultKey(result)}
                aria-selected={selectedResult !== null &&
                  resultKey(result) === resultKey(selectedResult)}
              >
                <div class="atlas-watchlist__result-symbol">
                  <SymbolColorRibbon
                    symbol={resultKey(result)}
                    color={colors.get(resultKey(result)) ?? null}
                  />

                  <Avatar class="atlas-watchlist__result-avatar">
                    {#if logo(result)}
                      <AvatarImage src={logo(result)} alt="" loading="lazy" />
                    {/if}
                    <AvatarFallback aria-hidden="true">{initial(result)}</AvatarFallback>
                  </Avatar>

                  <span class="atlas-watchlist__result-text">
                    <span class="atlas-watchlist__result-ticker">{shortName(result)}</span>
                    <span class="atlas-watchlist__result-meta">{result.exchange ?? ""}</span>
                  </span>
                </div>

                <span class="atlas-watchlist__result-description">{label(result)}</span>

                <div class="atlas-watchlist__result-actions">
                  {#if isExisting(result)}
                    <Button
                      class="atlas-watchlist__result-focus"
                      aria-label={`Focus ${label(result)} in watchlist`}
                      title="Focus in watchlist"
                      disabled={removing !== null || focusing !== null}
                      onclick={() => void focus(result)}
                    >
                      <svg viewBox="0 0 16 16" aria-hidden="true">
                        <circle
                          cx="8"
                          cy="8"
                          r="2.6"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="1.2"
                        ></circle>
                        <path
                          d="M8 1.5v3M8 11.5v3M1.5 8h3M11.5 8h3"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="1.2"
                          stroke-linecap="round"
                        ></path>
                      </svg>
                    </Button>
                    <Button
                      class="atlas-watchlist__result-delete"
                      aria-label={`Remove ${label(result)} from watchlist`}
                      title="Remove from watchlist"
                      disabled={removing !== null || focusing !== null}
                      onclick={() => void remove(result)}
                    >
                      <svg viewBox="0 0 16 16" aria-hidden="true">
                        <path
                          d="M3.5 4.5h9M6 4.5V3h4v1.5M5 4.5l.5 8h5l.5-8M7 7v3.5M9 7v3.5"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="1.2"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                        ></path>
                      </svg>
                    </Button>
                  {:else}
                    <Button
                      class="atlas-watchlist__result-add"
                      aria-label={`Add ${label(result)} to watchlist`}
                      title="Add to watchlist"
                      disabled={adding !== null || focusing !== null}
                      onclick={() => void add(result)}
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
                    </Button>
                  {/if}
                </div>
              </div>
            {/each}
          {:else}
            <div class="atlas-watchlist__dialog-empty">
              <svg class="atlas-watchlist__dialog-ghost" viewBox="0 0 120 120" aria-hidden="true">
                <path
                  d="M28 96V54c0-18 14-32 32-32s32 14 32 32v42l-12-10-12 10-10-8-10 8-12-10-8 10Z"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="3"
                  stroke-linejoin="round"
                ></path>
                <circle cx="50" cy="54" r="2.5" fill="currentColor"></circle>
                <circle cx="70" cy="54" r="2.5" fill="currentColor"></circle>
                <path
                  d="M33 40 22 30M87 40l11-10"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="3"
                  stroke-linecap="round"
                ></path>
              </svg>
              <span>No symbols match your criteria</span>
            </div>
          {/if}
        </div>
      {/if}
    </div>
  </DialogContent>
</Dialog>
