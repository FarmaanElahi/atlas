<script lang="ts">
  import { SvelteMap } from "svelte/reactivity";
  import type { Trade, TradePage, TradeSummary } from "@atlas/core/lib/journal/trade";
  import { entryFills, exitFills } from "@atlas/core/lib/journal/trade";
  import { columnsFor, sideLabel, type JournalColumnId, type JournalLayout } from "./columns";
  import {
    formatClock,
    formatDuration,
    formatPrice,
    formatSignedMoney,
    formatSignedPercent,
    toneOf,
  } from "./format";

  interface Props {
    page: TradePage;
    layout: JournalLayout;
    busy: boolean;
    sortColumn: JournalColumnId | null;
    sortDescending: boolean;
    onSort: (column: JournalColumnId) => void;
    onNew: () => void;
    onEdit: (trade: Trade) => void;
  }

  let { page, layout, busy, sortColumn, sortDescending, onSort, onNew, onEdit }: Props = $props();

  const columns = $derived(columnsFor(layout));
  let expandedKey = $state<string | null>(null);

  const logos = new SvelteMap<string, string | null>();
  const pending: Record<string, true> = {};
  let failedLogos = $state<string[]>([]);

  function symbolKey(trade: Trade): string {
    return `${trade.symbol.exchange}:${trade.symbol.tradingSymbol}`;
  }

  // Resolve each visible symbol once; failures are cached as null so a row
  // does not retry on every render.
  $effect(() => {
    const platformSymbols = window.atlasPlatformSymbols;
    if (!platformSymbols) return;

    for (const summary of page.trades) {
      const key = symbolKey(summary.trade);
      if (logos.has(key) || pending[key]) continue;

      pending[key] = true;
      void platformSymbols
        .resolve(summary.trade.symbol)
        .then((resolved) => logos.set(key, resolved?.logoUrls?.[0] ?? null))
        .catch(() => logos.set(key, null))
        .finally(() => delete pending[key]);
    }
  });

  function logoFor(trade: Trade): string | null {
    const key = symbolKey(trade);
    const logo = logos.get(key) ?? null;
    return failedLogos.includes(key) ? null : logo;
  }

  function markLogoFailed(trade: Trade): void {
    const key = symbolKey(trade);
    if (!failedLogos.includes(key)) failedLogos = [...failedLogos, key];
  }

  function toggle(summary: TradeSummary): void {
    expandedKey = expandedKey === summary.trade.id ? null : summary.trade.id;
  }
</script>

<div
  class="atlas-journal__table"
  class:is-full={layout === "full"}
  class:is-compact={layout === "compact"}
  class:is-tiny={layout === "tiny"}
>
  <div class="atlas-journal__table-head" role="row">
    {#each columns as column (column.id)}
      <button
        class="atlas-journal__column"
        class:is-right={column.align === "right"}
        class:is-sorted={sortColumn === column.id}
        type="button"
        role="columnheader"
        onclick={() => onSort(column.id)}
        title={`Sort by ${column.label}`}
      >
        <span>{column.label}</span>
        {#if sortColumn === column.id}
          <span class="atlas-journal__sort-arrow" aria-hidden="true">
            {sortDescending ? "↓" : "↑"}
          </span>
        {/if}
      </button>
    {/each}
  </div>

  <div class="atlas-journal__rows" data-busy={busy} aria-label="Journal trades">
    {#if page.total === 0}
      <div class="atlas-watchlist__state is-empty">
        <span>No trades yet.</span>
        <button class="atlas-watchlist__empty-action" type="button" onclick={onNew}>
          Add a trade
        </button>
      </div>
    {:else}
      {#each page.trades as summary (summary.trade.id)}
        <div
          class="atlas-journal__row is-clickable"
          role="row"
          tabindex="0"
          onclick={() => toggle(summary)}
          onkeydown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              toggle(summary);
            }
          }}
        >
          <span class="atlas-journal__cell atlas-journal__cell--symbol">
            {#if logoFor(summary.trade)}
              <img
                class="atlas-watchlist__logo"
                src={logoFor(summary.trade)}
                alt=""
                loading="lazy"
                onerror={() => markLogoFailed(summary.trade)}
              />
            {:else}
              <span class="atlas-watchlist__monogram" aria-hidden="true">
                {summary.trade.symbol.tradingSymbol.charAt(0).toUpperCase()}
              </span>
            {/if}
            <button
              class="atlas-journal__symbol-button"
              type="button"
              title="Open trade"
              onclick={(event) => {
                event.stopPropagation();
                if (summary.trade.source === "manual") onEdit(summary.trade);
                else toggle(summary);
              }}
            >
              <span class="atlas-journal__symbol">{summary.trade.symbol.tradingSymbol}</span>
            </button>
          </span>

          {#if layout !== "tiny"}
            <span
              class="atlas-journal__cell atlas-journal__cell--side"
              data-direction={summary.trade.direction}
            >
              {sideLabel(summary)}
            </span>
          {/if}

          <span class="atlas-journal__cell is-right">{summary.entryQuantity}</span>

          {#if layout === "full"}
            <span class="atlas-journal__cell is-right">{formatPrice(summary.avgEntryPrice)}</span>
            <span class="atlas-journal__cell is-right">{formatPrice(summary.avgExitPrice)}</span>
          {/if}

          <span class="atlas-journal__cell is-right" data-tone={toneOf(summary.netPnl)}>
            {formatSignedMoney(summary.netPnl)}
          </span>

          {#if layout !== "tiny"}
            <span class="atlas-journal__cell is-right" data-tone={toneOf(summary.returnPct)}>
              {formatSignedPercent(summary.returnPct)}
            </span>
          {/if}

          {#if layout === "full"}
            <span class="atlas-journal__cell is-right">
              {#if summary.status === "open"}
                <span class="atlas-journal__open" title="Still open">open</span>
              {:else}
                {formatDuration(summary.durationMs)}
              {/if}
            </span>
          {/if}
        </div>

        {#if expandedKey === summary.trade.id}
          <div class="atlas-journal__details">
            <div class="atlas-journal__legs" role="table" aria-label="Trade executions">
              <div class="atlas-journal__legs-head" role="row">
                <span role="columnheader">Leg</span>
                <span role="columnheader">Side</span>
                <span class="is-right" role="columnheader">Qty</span>
                <span class="is-right" role="columnheader">Price</span>
                <span class="is-right" role="columnheader">Time</span>
              </div>

              {#each entryFills(summary.trade) as fill (fill.id)}
                <div class="atlas-journal__leg" role="row">
                  <span class="atlas-journal__leg-kind">Entry</span>
                  <span class="atlas-journal__leg-side" data-side={fill.side}>
                    {fill.side === "buy" ? "Buy" : "Sell"}
                  </span>
                  <span class="is-right">{fill.quantity}</span>
                  <span class="is-right">{formatPrice(fill.price)}</span>
                  <span class="is-right">{formatClock(fill.at)}</span>
                </div>
              {/each}

              {#each exitFills(summary.trade) as fill (fill.id)}
                <div class="atlas-journal__leg" role="row">
                  <span class="atlas-journal__leg-kind">Exit</span>
                  <span class="atlas-journal__leg-side" data-side={fill.side}>
                    {fill.side === "buy" ? "Buy" : "Sell"}
                  </span>
                  <span class="is-right">{fill.quantity}</span>
                  <span class="is-right">{formatPrice(fill.price)}</span>
                  <span class="is-right">{formatClock(fill.at)}</span>
                </div>
              {/each}

              {#if summary.exitQuantity === 0}
                <div class="atlas-journal__leg is-muted" role="row">
                  <span class="atlas-journal__leg-kind">Exit</span>
                  <span>Still open</span>
                </div>
              {/if}

              <div class="atlas-journal__legs-foot" role="row">
                <span></span>
                <span>Avg</span>
                <span class="is-right">{summary.entryQuantity}</span>
                <span class="is-right">{formatPrice(summary.avgEntryPrice)}</span>
                <span class="is-right">
                  {#if summary.avgExitPrice === null}
                    —
                  {:else}
                    {formatPrice(summary.avgExitPrice)}
                  {/if}
                </span>
              </div>
            </div>

            {#if summary.trade.notes !== ""}
              <div class="atlas-journal__detail-group">
                <span class="atlas-journal__detail-title">Notes</span>
                <span class="atlas-journal__detail-notes">{summary.trade.notes}</span>
              </div>
            {/if}

            {#if summary.trade.tags.length > 0}
              <span class="atlas-journal__tags">
                {#each summary.trade.tags as tag (tag)}
                  <span class="atlas-journal__tag">{tag}</span>
                {/each}
              </span>
            {/if}

            <div class="atlas-journal__details-actions">
              {#if summary.rMultiple !== null}
                <span class="atlas-journal__details-muted">{summary.rMultiple}R</span>
              {/if}
              <button
                class="atlas-journal__link"
                type="button"
                onclick={() => onEdit(summary.trade)}
              >
                Edit
              </button>
            </div>
          </div>
        {/if}
      {/each}
    {/if}
  </div>
</div>
