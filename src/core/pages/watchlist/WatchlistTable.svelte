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
    canDeleteSymbols: boolean;
    onDeleteSymbol: (symbol: string) => void;
    onSelectSymbol: (symbol: string) => void;
    onContextMenu: (event: MouseEvent, symbol: string) => void;
    onToggleSection: (key: string) => void;
  }

  let {
    status,
    error,
    rows,
    activeSymbol,
    showLogos,
    showQuotes,
    canDeleteSymbols,
    onDeleteSymbol,
    onSelectSymbol,
    onContextMenu,
    onToggleSection,
  }: Props = $props();

  function rowKey(row: WatchlistRow): string {
    return row.kind === "section" ? `s:${row.key}` : `r:${row.key}`;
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
      <span aria-hidden="true"></span>
    </div>

    <div class="atlas-watchlist__rows" id="atlas-watchlist-rows">
      {#if rows.length === 0}
        <div class="atlas-watchlist__state">This watchlist is empty.</div>
      {:else}
        {#each rows as row (rowKey(row))}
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
              canDelete={canDeleteSymbols}
              onDelete={onDeleteSymbol}
              onSelect={onSelectSymbol}
              onNavigate={navigate}
              onContextMenu={(event) => onContextMenu(event, row.symbol)}
            />
          {/if}
        {/each}
      {/if}
    </div>
  {/if}
</div>
