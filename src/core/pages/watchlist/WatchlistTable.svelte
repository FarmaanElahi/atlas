<script lang="ts">
  import WatchlistRowView from "./WatchlistRow.svelte";
  import WatchlistSection from "./WatchlistSection.svelte";
  import type { WatchlistRow, WatchlistStatus } from "./types";

  interface Props {
    status: WatchlistStatus;
    error: string;
    rows: WatchlistRow[];
    activeSymbol: string | null;
    showLogos: boolean;
    showQuotes: boolean;
    onSelectSymbol: (symbol: string) => void;
    onToggleSection: (key: string) => void;
  }

  let {
    status,
    error,
    rows,
    activeSymbol,
    showLogos,
    showQuotes,
    onSelectSymbol,
    onToggleSection,
  }: Props = $props();

  // Index keys tolerate duplicate host sections/symbols. PR2 can switch to
  // stable occurrence keys when quote rows gain local state.
  function rowKey(row: WatchlistRow, index: number): string {
    return row.kind === "section" ? `s:${index}:${row.key}` : `r:${index}:${row.symbol}`;
  }

  function navigate(event: KeyboardEvent): void {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;

    const button = event.currentTarget as HTMLButtonElement | null;
    const container = button?.closest(".atlas-watchlist__rows");
    if (!button || !container) return;

    const buttons = [...container.querySelectorAll<HTMLButtonElement>(".atlas-watchlist__row")];
    if (!buttons.length) return;

    const current = buttons.indexOf(button);
    let next = current;

    if (event.key === "ArrowDown")
      next = current < 0 ? 0 : Math.min(current + 1, buttons.length - 1);
    else if (event.key === "ArrowUp") next = current <= 0 ? 0 : current - 1;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = buttons.length - 1;

    event.preventDefault();
    event.stopPropagation();

    const nextButton = buttons[next];
    if (!nextButton) return;
    nextButton.focus();

    const symbol = nextButton.dataset.symbol;
    if (symbol) onSelectSymbol(symbol);
  }
</script>

<div class="atlas-watchlist__main">
  {#if status === "loading"}
    <div class="atlas-watchlist__state">Loading watchlist…</div>
  {:else if status === "error"}
    <div class="atlas-watchlist__state">{error}</div>
  {:else if status === "empty"}
    <div class="atlas-watchlist__state">No watchlists available.</div>
  {:else if status === "no-active"}
    <div class="atlas-watchlist__state">No active watchlist.</div>
  {:else}
    <div class="atlas-watchlist__columns" class:is-no-quotes={!showQuotes}>
      <span>Symbol</span>
      {#if showQuotes}
        <span class="is-right">Last</span>
        <span class="is-right">Chg</span>
        <span class="is-right">Chg%</span>
      {/if}
    </div>

    <div class="atlas-watchlist__rows" id="atlas-watchlist-rows">
      {#if rows.length === 0}
        <div class="atlas-watchlist__state">This watchlist is empty.</div>
      {:else}
        {#each rows as row, index (rowKey(row, index))}
          {#if row.kind === "section"}
            <WatchlistSection
              sectionKey={row.key}
              title={row.title}
              collapsed={row.collapsed}
              onToggle={onToggleSection}
            />
          {:else if !row.hidden}
            <WatchlistRowView
              symbol={row.symbol}
              {activeSymbol}
              {showLogos}
              {showQuotes}
              onSelect={onSelectSymbol}
              onNavigate={navigate}
            />
          {/if}
        {/each}
      {/if}
    </div>
  {/if}
</div>
