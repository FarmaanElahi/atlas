<script lang="ts">
  import WatchlistRowView from "./WatchlistRow.svelte";
  import WatchlistSection from "./WatchlistSection.svelte";
  import type { WatchlistRow, WatchlistStatus } from "./types";

  interface Props {
    status: WatchlistStatus;
    error: string;
    rows: WatchlistRow[];
    activeSymbol: string | null;
    logoFailures: Record<string, boolean>;
    onSelectSymbol: (symbol: string) => void;
    onLogoError: (symbol: string) => void;
    onToggleSection: (title: string) => void;
  }

  let {
    status,
    error,
    rows,
    activeSymbol,
    logoFailures,
    onSelectSymbol,
    onLogoError,
    onToggleSection,
  }: Props = $props();

</script>

<div class="atlas-watchlist__main">
  {#if status === "loading"}
    <div class="atlas-watchlist__state">Loading watchlist…</div>
  {:else if status === "error"}
    <div class="atlas-watchlist__state">{error}</div>
  {:else if status === "empty"}
    <div class="atlas-watchlist__state">No watchlists available.</div>
  {:else}
    <div class="atlas-watchlist__columns"><span>Symbol</span></div>

    <div class="atlas-watchlist__rows">
      {#if rows.length === 0}
        <div class="atlas-watchlist__state">This watchlist is empty.</div>
      {:else}
        {#each rows as row}
          {#if row.kind === "section"}
            <WatchlistSection
              title={row.title}
              collapsed={row.collapsed}
              onToggle={onToggleSection}
            />
          {:else}
            <WatchlistRowView
              symbol={row.symbol}
              resolved={row.resolved}
              selected={row.symbol === activeSymbol}
              logoFailed={!!logoFailures[row.symbol]}
              onSelect={onSelectSymbol}
              onLogoError={onLogoError}
            />
          {/if}
        {/each}
      {/if}
    </div>
  {/if}
</div>
