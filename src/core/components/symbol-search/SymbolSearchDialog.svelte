<script lang="ts">
  import { onMount, type Snippet } from "svelte";
  import type { SearchSymbolResultItem } from "@atlas/types/chart";

  interface Props {
    title: string;
    onClose: () => void;
    /** When set, clicking or pressing Enter on a row returns it. */
    onPick?: (item: SearchSymbolResultItem) => void;
    /** Optional per-row leading content, e.g. a colour ribbon. */
    leading?: Snippet<[SearchSymbolResultItem]>;
    /** Optional per-row trailing actions. */
    actions?: Snippet<[SearchSymbolResultItem]>;
    emptyText?: string;
  }

  let {
    title,
    onClose,
    onPick,
    leading,
    actions,
    emptyText = "No symbols match your criteria",
  }: Props = $props();

  let dialog = $state<HTMLDialogElement>();
  let input = $state<HTMLInputElement>();
  let resultsBox = $state<HTMLDivElement>();
  let query = $state("");
  let results = $state<SearchSymbolResultItem[]>([]);
  let active = $state(0);
  let searching = $state(false);
  let error = $state("");
  let failedLogos = $state<string[]>([]);
  let searchTimer: ReturnType<typeof setTimeout> | undefined;
  let searchGeneration = 0;

  const visible = $derived(results.slice(0, 30));

  function open(): void {
    dialog?.showModal();
    input?.focus();
  }

  onMount(() => {
    open();
    return () => {
      if (searchTimer) clearTimeout(searchTimer);
    };
  });

  export function resultKey(result: SearchSymbolResultItem): string {
    return result.ticker ?? result.symbol;
  }

  function close(): void {
    dialog?.close();
    onClose();
  }

  function onInput(event: Event): void {
    query = (event.currentTarget as HTMLInputElement).value;
    schedule();
  }

  function schedule(): void {
    searchGeneration += 1;
    if (searchTimer) clearTimeout(searchTimer);

    const value = query.trim();
    if (value === "") {
      results = [];
      active = 0;
      searching = false;
      error = "";
      return;
    }

    // Autocomplete is intentionally debounced; this is a one-shot timer.
    searchTimer = setTimeout(() => void run(value, searchGeneration), 250);
  }

  async function run(value = query.trim(), generation = searchGeneration): Promise<void> {
    if (!value) return;

    const symbols = window.atlasSymbols;
    if (!symbols) {
      error = "Symbols API is not available.";
      return;
    }

    searching = true;
    error = "";
    try {
      const items = await symbols.search(value);
      if (generation !== searchGeneration) return;
      results = items;
      active = 0;
    } catch (cause) {
      if (generation !== searchGeneration) return;
      error = cause instanceof Error ? cause.message : String(cause);
      results = [];
    } finally {
      if (generation === searchGeneration) searching = false;
    }
  }

  function move(delta: number): void {
    if (visible.length === 0) return;
    active = Math.min(Math.max(active + delta, 0), visible.length - 1);
    resultsBox
      ?.querySelectorAll(".atlas-watchlist__result-row")
      [active]?.scrollIntoView({ block: "nearest" });
  }

  function onSearchKeydown(event: KeyboardEvent): void {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      move(1);
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      move(-1);
      return;
    }
    if (event.key === "Enter" && onPick) {
      event.preventDefault();
      const item = visible[active];
      if (item) pick(item);
    }
  }

  function pick(item: SearchSymbolResultItem): void {
    if (!onPick) return;
    dialog?.close();
    onPick(item);
  }

  function label(result: SearchSymbolResultItem): string {
    return result.name ?? result.full_name ?? result.symbol;
  }

  function shortName(result: SearchSymbolResultItem): string {
    return result.Ticker_t ?? result.Sym_t ?? result.symbol.replace(/-[A-Z]+$/, "");
  }

  function logo(result: SearchSymbolResultItem): string | null {
    return result.logo_urls?.[0] ?? null;
  }

  function logoFailed(result: SearchSymbolResultItem): boolean {
    return failedLogos.includes(resultKey(result));
  }

  function markLogoFailed(result: SearchSymbolResultItem): void {
    failedLogos = [...failedLogos, resultKey(result)];
  }

  function initial(result: SearchSymbolResultItem): string {
    return (Array.from(label(result).trim())[0] ?? "?").toUpperCase();
  }
</script>

<dialog
  class="atlas-watchlist__dialog"
  bind:this={dialog}
  oncancel={(event) => {
    event.preventDefault();
    close();
  }}
>
  <div class="atlas-watchlist__dialog-body">
    <div class="atlas-watchlist__panel-header">
      <span>{title}</span>
      <button class="atlas-watchlist__panel-close" type="button" aria-label="Close" onclick={close}>
        ×
      </button>
    </div>

    <form
      class="atlas-watchlist__dialog-search"
      onsubmit={(event) => {
        event.preventDefault();
        void run();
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
      <input
        bind:this={input}
        value={query}
        oninput={onInput}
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
    </div>

    {#if error}
      <div class="atlas-watchlist__dialog-message">{error}</div>
    {:else}
      <div class="atlas-watchlist__dialog-results" bind:this={resultsBox}>
        {#if searching && results.length === 0}
          <div class="atlas-watchlist__dialog-message">Searching…</div>
        {:else if visible.length}
          {#each visible as result, index (resultKey(result))}
            <div
              class="atlas-watchlist__result-row"
              class:is-selected={index === active}
              class:is-pickable={!!onPick}
              data-result-key={resultKey(result)}
              aria-selected={index === active}
              onclick={() => pick(result)}
              onmouseenter={() => (active = index)}
            >
              <div class="atlas-watchlist__result-symbol">
                {@render leading?.(result)}

                <span class="atlas-watchlist__result-avatar">
                  {#if logo(result) && !logoFailed(result)}
                    <img
                      src={logo(result)}
                      alt=""
                      loading="lazy"
                      onerror={() => markLogoFailed(result)}
                    />
                  {:else}
                    <span aria-hidden="true">{initial(result)}</span>
                  {/if}
                </span>

                <span class="atlas-watchlist__result-text">
                  <span class="atlas-watchlist__result-ticker">{shortName(result)}</span>
                  <span class="atlas-watchlist__result-meta">{result.exchange ?? ""}</span>
                </span>
              </div>

              <span class="atlas-watchlist__result-description">{label(result)}</span>

              {#if actions}
                <div class="atlas-watchlist__result-actions">
                  {@render actions(result)}
                </div>
              {/if}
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
            <span>{emptyText}</span>
          </div>
        {/if}
      </div>
    {/if}
  </div>
</dialog>
