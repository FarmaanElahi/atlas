<script lang="ts">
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
        <div class="atlas-journal__row" role="row">
          <span class="atlas-journal__cell atlas-journal__cell--symbol">
            <button
              class="atlas-journal__symbol-toggle"
              type="button"
              aria-expanded={expandedKey === summary.trade.id}
              title="Show entries and exits"
              onclick={() => toggle(summary)}
            >
              <span
                class="atlas-journal__chevron"
                data-open={expandedKey === summary.trade.id}
                aria-hidden="true">›</span
              >
              <span class="atlas-journal__symbol">{summary.trade.symbol.tradingSymbol}</span>
            </button>
            {#if layout === "full"}
              <span class="atlas-journal__symbol-exchange">{summary.trade.symbol.exchange}</span>
            {/if}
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
            <div class="atlas-journal__detail-group">
              <span class="atlas-journal__detail-title">Entry</span>
              <span class="atlas-journal__detail-summary">
                {summary.entryQuantity} @ {formatPrice(summary.avgEntryPrice)}
              </span>
              {#each entryFills(summary.trade) as fill (fill.id)}
                <span class="atlas-journal__fill">
                  <span>{formatClock(fill.at)}</span>
                  <span class="atlas-journal__fill-price"
                    >{fill.quantity} × {formatPrice(fill.price)}</span
                  >
                </span>
              {/each}
            </div>

            <div class="atlas-journal__detail-group">
              <span class="atlas-journal__detail-title">
                {summary.status === "open" ? "Exit so far" : "Exit"}
              </span>
              {#if summary.exitQuantity === 0}
                <span class="atlas-journal__details-muted">Still open.</span>
              {:else}
                <span class="atlas-journal__detail-summary">
                  {summary.exitQuantity} @ {formatPrice(summary.avgExitPrice)}
                </span>
                {#each exitFills(summary.trade) as fill (fill.id)}
                  <span class="atlas-journal__fill">
                    <span>{formatClock(fill.at)}</span>
                    <span class="atlas-journal__fill-price"
                      >{fill.quantity} × {formatPrice(fill.price)}</span
                    >
                  </span>
                {/each}
              {/if}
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
