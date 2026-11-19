<script lang="ts">
  import type { Trade, TradePage } from "@atlas/core/lib/journal/types";
  import {
    accountLabel,
    columnsFor,
    sideLabel,
    type JournalColumnId,
    type JournalLayout,
  } from "./columns";
  import {
    formatDuration,
    formatPrice,
    formatSignedMoney,
    formatSignedPercent,
    toneOf,
  } from "./format";

  interface Props {
    page: TradePage;
    accounts: { id: string; accountId: string }[];
    layout: JournalLayout;
    busy: boolean;
    sortColumn: JournalColumnId | null;
    sortDescending: boolean;
    onSort: (column: JournalColumnId) => void;
    onImport: () => void;
  }

  let { page, accounts, layout, busy, sortColumn, sortDescending, onSort, onImport }: Props =
    $props();

  const columns = $derived(columnsFor(layout, accounts.length));

  function symbolLabel(trade: Trade): string {
    return trade.symbol.tradingSymbol;
  }
</script>

<div
  class="atlas-journal__table"
  class:is-full={layout === "full"}
  class:is-compact={layout === "compact"}
  class:is-tiny={layout === "tiny"}
  class:is-multi={accounts.length > 1}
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
        <button class="atlas-watchlist__empty-action" type="button" onclick={onImport}>
          Import a tradebook
        </button>
      </div>
    {:else}
      {#each page.trades as trade (trade.tradeKey)}
        <div class="atlas-journal__row" role="row">
          <span class="atlas-journal__cell atlas-journal__cell--symbol">
            <span class="atlas-journal__symbol">{symbolLabel(trade)}</span>
            {#if layout === "full"}
              <span class="atlas-journal__symbol-exchange">{trade.symbol.exchange}</span>
            {/if}
          </span>

          {#if layout === "full" && accounts.length > 1}
            <span class="atlas-journal__cell atlas-journal__cell--account">
              {accountLabel(trade.accountId)}
            </span>
          {/if}

          {#if layout !== "tiny"}
            <span
              class="atlas-journal__cell atlas-journal__cell--side"
              data-direction={trade.direction}
            >
              {sideLabel(trade)}
            </span>
          {/if}

          <span class="atlas-journal__cell is-right">{trade.quantity}</span>

          {#if layout === "full"}
            <span class="atlas-journal__cell is-right">{formatPrice(trade.avgEntryPrice)}</span>
            <span class="atlas-journal__cell is-right">{formatPrice(trade.avgExitPrice)}</span>
          {/if}

          <span class="atlas-journal__cell is-right" data-tone={toneOf(trade.netPnl)}>
            {formatSignedMoney(trade.netPnl)}
          </span>

          {#if layout !== "tiny"}
            <span class="atlas-journal__cell is-right" data-tone={toneOf(trade.returnPct)}>
              {formatSignedPercent(trade.returnPct)}
            </span>
          {/if}

          {#if layout === "full"}
            <span class="atlas-journal__cell is-right">
              {#if trade.status === "open"}
                <span class="atlas-journal__open" title="Still open">open</span>
              {:else}
                {formatDuration(trade.durationMs)}
              {/if}
            </span>
          {/if}
        </div>
      {/each}
    {/if}
  </div>
</div>
