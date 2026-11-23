<script lang="ts">
  import { Avatar, AvatarFallback, AvatarImage } from "@ui-sdk/svelte/avatar";
  import { SvelteMap, SvelteSet } from "svelte/reactivity";
  import { Button } from "@ui-sdk/svelte/button";
  import { Checkbox, CheckboxIndicator } from "@ui-sdk/svelte/checkbox";
  import {
    Accordion,
    AccordionItem,
    AccordionPanel,
    AccordionTrigger,
  } from "@ui-sdk/svelte/accordion";
  import { Tree, TreeGroup, TreeItem, TreeItemIndicator, TreeItemLabel } from "@ui-sdk/svelte/tree";
  import {
    ScrollArea,
    ScrollAreaContent,
    ScrollAreaScrollbar,
    ScrollAreaThumb,
    ScrollAreaViewport,
  } from "@ui-sdk/svelte/scroll-area";
  import {
    Dialog,
    DialogBackdrop,
    DialogClose,
    DialogContent,
    DialogTitle,
  } from "@ui-sdk/svelte/dialog";
  import { orderLegs, type OrderLeg, type TradeFill } from "@atlas/core/lib/journal/trade";
  import type { Trade, TradePage, TradeSummary } from "@atlas/core/lib/journal/trade";
  import type { TradePerformance } from "@atlas/core/lib/journal/performance";
  import {
    columnsForSelection,
    sideLabel,
    type JournalColumnId,
    type JournalLayout,
  } from "./columns";
  import {
    formatDuration,
    formatMoney,
    formatPrice,
    formatSignedMoney,
    formatSignedPercent,
    formatExecutionTime,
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
    onReload: () => Promise<void>;
    onFocusTrade: (trade: Trade) => void;
    onFocusFills: (trade: Trade, fillIds: string[]) => void;
    selectable: boolean;
    privacy: boolean;
    visibleColumns: JournalColumnId[] | null;
    tradeMetrics: Record<string, TradePerformance>;
  }

  let {
    page,
    layout,
    busy,
    sortColumn,
    sortDescending,
    onSort,
    onNew,
    onEdit,
    onReload,
    onFocusTrade,
    onFocusFills,
    selectable,
    privacy,
    visibleColumns,
    tradeMetrics,
  }: Props = $props();

  const selected = new SvelteSet<string>();

  $effect(() => {
    if (!selectable) selected.clear();
  });
  let splitOpen = $state(false);
  const splitFills = new SvelteSet<string>();
  let working = $state(false);
  let actionError = $state<string | null>(null);

  const selectedTrades = $derived(page.trades.filter((summary) => selected.has(summary.trade.id)));

  async function merge(): Promise<void> {
    const api = window.atlasJournal;
    if (!api || selected.size < 2) return;

    working = true;
    actionError = null;
    try {
      await api.mergeTrades([...selected]);
      selected.clear();
      await onReload();
    } catch (cause) {
      actionError = cause instanceof Error ? cause.message : String(cause);
    } finally {
      working = false;
    }
  }

  function openSplit(): void {
    const [only] = selectedTrades;
    if (!only) return;
    splitFills.clear();
    splitOpen = true;
  }

  async function confirmSplit(): Promise<void> {
    const api = window.atlasJournal;
    const [only] = selectedTrades;
    if (!api || !only || splitFills.size === 0) return;

    working = true;
    actionError = null;
    try {
      await api.splitTrade(only.trade.id, [...splitFills]);
      selected.clear();
      splitOpen = false;
      await onReload();
    } catch (cause) {
      actionError = cause instanceof Error ? cause.message : String(cause);
    } finally {
      working = false;
    }
  }

  const columns = $derived(columnsForSelection(layout, visibleColumns));
  const template = $derived(columns.map((column) => column.width).join(" "));
  let expandedKey = $state<string | null>(null);

  function metricOf(summary: TradeSummary): TradePerformance | undefined {
    return tradeMetrics[summary.trade.id];
  }

  function allocationText(summary: TradeSummary): string {
    const metrics = metricOf(summary);
    return metrics ? `${metrics.allocationPct.toFixed(1)}%` : "—";
  }

  function rocText(summary: TradeSummary): string {
    if (summary.exitQuantity === 0) return "—";
    const metrics = metricOf(summary);
    return metrics ? formatSignedPercent(metrics.rocPct) : "—";
  }

  function focusLeg(summary: TradeSummary, leg: OrderLeg): void {
    onFocusFills(summary.trade, leg.fillIds);
  }

  function fillsOf(summary: TradeSummary, leg: OrderLeg): TradeFill[] {
    const ids = new Set(leg.fillIds);
    return summary.trade.fills.filter((fill) => ids.has(fill.id));
  }

  const logos = new SvelteMap<string, string | null>();
  const pending: Record<string, true> = {};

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
    return logos.get(symbolKey(trade)) ?? null;
  }

  function toggle(summary: TradeSummary): void {
    expandedKey = expandedKey === summary.trade.id ? null : summary.trade.id;
  }
</script>

{#if selected.size > 0}
  <div class="atlas-journal__bulk">
    <span class="atlas-journal__bulk-count">{selected.size} selected</span>
    <Button disabled={working || selected.size < 2} onclick={() => void merge()}>Merge</Button>
    <Button disabled={working || selected.size !== 1} onclick={openSplit}>Split</Button>
    <Button
      onclick={() => {
        selected.clear();
        actionError = null;
      }}
    >
      Clear
    </Button>
  </div>
  {#if actionError}
    <div class="atlas-journal__bulk atlas-journal__bulk--error">{actionError}</div>
  {/if}
{/if}

<div
  class="atlas-journal__table"
  class:is-full={layout === "full"}
  class:is-compact={layout === "compact"}
  class:is-tiny={layout === "tiny"}
>
  <div class="atlas-journal__table-head" role="row" style:grid-template-columns={template}>
    {#each columns as column (column.id)}
      {#if column.sortField !== null}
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
      {:else}
        <span
          class="atlas-journal__column"
          class:is-right={column.align === "right"}
          role="columnheader"
          title={`${column.label} at entry; not sortable yet`}
        >
          <span>{column.label}</span>
        </span>
      {/if}
    {/each}
  </div>

  <ScrollArea class="atlas-journal__rows atlas-table-scroll" data-busy={busy}>
    <ScrollAreaViewport
      class="atlas-table-scroll__viewport"
      role="region"
      aria-label="Journal trades"
    >
      <ScrollAreaContent class="atlas-table-scroll__content">
        {#if page.total === 0}
          <div class="atlas-watchlist__state is-empty">
            <span>No trades yet.</span>
            <Button class="atlas-watchlist__empty-action" onclick={onNew}>Add a trade</Button>
          </div>
        {:else}
          <Accordion
            class="atlas-journal__accordion"
            value={expandedKey ? [expandedKey] : []}
            onValueChange={(next) => (expandedKey = next[0] ?? null)}
          >
            {#each page.trades as summary (summary.trade.id)}
              <AccordionItem value={summary.trade.id} class="atlas-journal__accordion-item">
                <AccordionTrigger>
                  {#snippet render({ props })}
                    <div
                      {...props}
                      class="atlas-journal__row is-clickable"
                      role="row"
                      style:grid-template-columns={template}
                      tabindex="0"
                    >
                      {#each columns as column (column.id)}
                        {#if column.id === "symbol"}
                          <span class="atlas-journal__cell atlas-journal__cell--symbol">
                            {#if selectable && summary.trade.source === "imported"}
                              <Checkbox
                                aria-label="Select trade"
                                checked={selected.has(summary.trade.id)}
                                onclick={(event) => event.stopPropagation()}
                                onCheckedChange={(checked) => {
                                  if (checked) selected.add(summary.trade.id);
                                  else selected.delete(summary.trade.id);
                                }}
                              >
                                <CheckboxIndicator />
                              </Checkbox>
                            {/if}
                            <Avatar class="atlas-watchlist__avatar">
                              {#if logoFor(summary.trade)}
                                <AvatarImage src={logoFor(summary.trade)} alt="" loading="lazy" />
                              {/if}
                              <AvatarFallback aria-hidden="true">
                                {summary.trade.symbol.tradingSymbol.charAt(0).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <button
                              class="atlas-journal__symbol-button"
                              type="button"
                              title="Mark on chart"
                              onclick={(event) => {
                                event.stopPropagation();
                                onFocusTrade(summary.trade);
                                if (expandedKey !== summary.trade.id) toggle(summary);
                              }}
                            >
                              <span class="atlas-journal__symbol"
                                >{summary.trade.symbol.tradingSymbol}</span
                              >
                            </button>
                          </span>
                        {:else if column.id === "side"}
                          <span
                            class="atlas-journal__cell atlas-journal__cell--side"
                            data-direction={summary.trade.direction}
                          >
                            {sideLabel(summary)}
                          </span>
                        {:else if column.id === "quantity"}
                          <span class="atlas-journal__cell is-right">{summary.entryQuantity}</span>
                        {:else if column.id === "avgEntryPrice"}
                          <span class="atlas-journal__cell is-right"
                            >{formatPrice(summary.avgEntryPrice)}</span
                          >
                        {:else if column.id === "avgExitPrice"}
                          <span class="atlas-journal__cell is-right"
                            >{formatPrice(summary.avgExitPrice)}</span
                          >
                        {:else if column.id === "netPnl"}
                          {#if summary.status === "open" && summary.exitQuantity === 0}
                            <span class="atlas-journal__cell is-right atlas-journal__open">—</span>
                          {:else if privacy}
                            <span class="atlas-journal__cell is-right atlas-journal__open">***</span
                            >
                          {:else}
                            <span
                              class="atlas-journal__cell is-right"
                              data-tone={toneOf(summary.netPnl)}
                            >
                              {formatSignedMoney(summary.netPnl)}
                            </span>
                          {/if}
                        {:else if column.id === "returnPct"}
                          {#if summary.status === "open" && summary.exitQuantity === 0}
                            <span class="atlas-journal__cell is-right atlas-journal__open">—</span>
                          {:else}
                            <span
                              class="atlas-journal__cell is-right"
                              data-tone={toneOf(summary.returnPct)}
                            >
                              {formatSignedPercent(summary.returnPct)}
                            </span>
                          {/if}
                        {:else if column.id === "allocPct"}
                          <span class="atlas-journal__cell is-right">{allocationText(summary)}</span
                          >
                        {:else if column.id === "rocPct"}
                          <span
                            class="atlas-journal__cell is-right"
                            data-tone={toneOf(metricOf(summary)?.rocPct ?? 0)}
                          >
                            {rocText(summary)}
                          </span>
                        {:else if column.id === "duration"}
                          <span class="atlas-journal__cell is-right">
                            {#if summary.status === "open"}
                              <span class="atlas-journal__open" title="Still open">open</span>
                            {:else}
                              {formatDuration(summary.durationMs)}
                            {/if}
                          </span>
                        {/if}
                      {/each}
                    </div>
                  {/snippet}
                </AccordionTrigger>

                <AccordionPanel>
                  {#snippet render({ props })}
                    <div {...props} class="atlas-journal__details">
                      <div class="atlas-journal__legs-summary">
                        {#if metricOf(summary)}
                          <span>
                            Portfolio at Entry
                            <strong>
                              {privacy
                                ? "***"
                                : formatMoney(metricOf(summary)?.capitalAtEntry ?? 0)}
                            </strong>
                          </span>
                          <span>
                            Peak Allocation <strong>{allocationText(summary)}</strong>
                            ({privacy
                              ? "***"
                              : formatMoney(metricOf(summary)?.peakPositionValue ?? 0)} max)
                          </span>
                          <span>
                            Portfolio ROC:
                            <strong data-tone={toneOf(metricOf(summary)?.rocPct ?? 0)}>
                              {rocText(summary)}
                            </strong>
                          </span>
                        {:else}
                          <span>Portfolio at Entry —</span>
                        {/if}
                      </div>

                      <div class="atlas-journal__legs-block">
                        <div class="atlas-journal__legs-heading">
                          <span>Consolidated Order Legs ({orderLegs(summary).length})</span>
                          <span
                            >Partial fills sharing the same order ID are aggregated into single legs</span
                          >
                        </div>

                        <Tree
                          class="atlas-journal__legs-tree"
                          aria-label="Consolidated order legs"
                          defaultExpanded={orderLegs(summary).map((leg) => `leg:${leg.key}`)}
                        >
                          {#each orderLegs(summary) as leg (leg.key)}
                            <TreeItem value={`leg:${leg.key}`} class="atlas-journal__leg-item">
                              <TreeItemLabel class="atlas-journal__leg-label">
                                <TreeItemIndicator class="atlas-journal__leg-indicator" />
                                <span class="atlas-journal__order-side" data-side={leg.side}>
                                  {leg.side === "buy" ? "BUY" : "SELL"}
                                </span>
                                <span class="atlas-journal__leg-qty">{leg.quantity}</span>
                                <span class="atlas-journal__leg-price">
                                  @ {formatPrice(leg.quantity > 0 ? leg.value / leg.quantity : 0)}
                                </span>
                                <span class="atlas-journal__leg-value">
                                  {privacy ? "***" : formatMoney(leg.value)}
                                </span>
                                <span class="atlas-journal__leg-order">
                                  {leg.orderId === null ? "Manual" : `#${leg.orderId}`}
                                </span>
                                <Button
                                  class="atlas-journal__leg-focus"
                                  aria-label="Mark this order leg on the chart"
                                  onclick={(event) => {
                                    event.stopPropagation();
                                    focusLeg(summary, leg);
                                  }}
                                >
                                  <svg viewBox="0 0 16 16" aria-hidden="true">
                                    <circle
                                      cx="8"
                                      cy="8"
                                      r="4.5"
                                      fill="none"
                                      stroke="currentColor"
                                      stroke-width="1.3"
                                    ></circle>
                                    <path
                                      d="M8 1.5v3M8 11.5v3M1.5 8h3M11.5 8h3"
                                      fill="none"
                                      stroke="currentColor"
                                      stroke-width="1.3"
                                      stroke-linecap="round"
                                    ></path>
                                  </svg>
                                </Button>
                              </TreeItemLabel>
                              <TreeGroup>
                                {#each fillsOf(summary, leg) as fill (fill.id)}
                                  <TreeItem value={`fill:${fill.id}`}>
                                    <TreeItemLabel class="atlas-journal__fill-label">
                                      <span class="atlas-journal__order-side" data-side={fill.side}>
                                        {fill.side === "buy" ? "Buy" : "Sell"}
                                      </span>
                                      <span>{fill.quantity} × {formatPrice(fill.price)}</span>
                                      <span class="atlas-journal__fill-time">
                                        {formatExecutionTime(fill.at)}
                                      </span>
                                    </TreeItemLabel>
                                  </TreeItem>
                                {/each}
                              </TreeGroup>
                            </TreeItem>
                          {/each}
                        </Tree>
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
                        <Button onclick={() => onEdit(summary.trade)}>Edit</Button>
                      </div>
                    </div>
                  {/snippet}
                </AccordionPanel>
              </AccordionItem>
            {/each}
          </Accordion>
        {/if}
      </ScrollAreaContent>
    </ScrollAreaViewport>
    <ScrollAreaScrollbar orientation="vertical">
      <ScrollAreaThumb />
    </ScrollAreaScrollbar>
  </ScrollArea>

  <Dialog
    bind:open={splitOpen}
    modal
    onOpenChangeComplete={(next) => {
      if (!next) splitFills.clear();
    }}
  >
    <DialogBackdrop />
    <DialogContent aria-label="Split trade">
      <div class="atlas-dialog-title-row">
        <DialogTitle>Split trade</DialogTitle>
        <DialogClose aria-label="Close">
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path
              d="m4 4 8 8M12 4l-8 8"
              fill="none"
              stroke="currentColor"
              stroke-width="1.4"
              stroke-linecap="round"
            ></path>
          </svg>
        </DialogClose>
      </div>
      <p class="atlas-journal__dialog-note">Choose the fills that move into a new trade.</p>
      <div class="atlas-journal__split-list">
        {#each selectedTrades[0]?.trade.fills ?? [] as fill (fill.id)}
          <label class="atlas-journal__split-row">
            <Checkbox
              checked={splitFills.has(fill.id)}
              onCheckedChange={(checked) => {
                if (checked) splitFills.add(fill.id);
                else splitFills.delete(fill.id);
              }}
            >
              <CheckboxIndicator />
            </Checkbox>
            <span>{fill.side === "buy" ? "Buy" : "Sell"}</span>
            <span>{fill.quantity} × {fill.price}</span>
          </label>
        {/each}
      </div>
      <div class="atlas-dialog-actions">
        <Button onclick={() => (splitOpen = false)}>Cancel</Button>
        <Button
          data-variant="solid"
          disabled={working || splitFills.size === 0}
          onclick={() => void confirmSplit()}
        >
          Split
        </Button>
      </div>
    </DialogContent>
  </Dialog>
</div>
