<script lang="ts">
  import ColorRibbon from "@atlas/core/components/color-ribbon/ColorRibbon.svelte";
  import {
    DEFAULT_WATCHLIST_SETTINGS,
    type WatchlistColumnKey,
    type WatchlistColumnVisibility,
    type WatchlistColumnWidths,
  } from "@atlas/core/lib/watchlist/watchlist";
  import WatchlistRowView from "./WatchlistRow.svelte";
  import WatchlistSection from "./WatchlistSection.svelte";
  import type {
    WatchlistRow,
    WatchlistSortKey,
    WatchlistSortState,
    WatchlistStatus,
  } from "./types";

  interface Props {
    status: WatchlistStatus;
    error: string;
    rows: WatchlistRow[];
    activeSymbol: string | null;
    columns: WatchlistColumnVisibility;
    columnWidths: WatchlistColumnWidths;
    sort: WatchlistSortState | null;
    canSort: boolean;
    canRestore: boolean;
    canAddSymbol: boolean;
    canDeleteSymbols: boolean;
    onDeleteSymbol: (symbol: string) => void;
    onSelectSymbol: (symbol: string) => void;
    onContextMenu: (event: MouseEvent, symbol: string) => void;
    onColumnWidthsChange: (widths: WatchlistColumnWidths) => void;
    onSort: (key: WatchlistSortKey) => void;
    onRestoreSort: () => void;
    onAddSymbol: () => void;
    onDeleteSection: (key: string) => void;
    onToggleSection: (key: string) => void;
  }

  let {
    status,
    error,
    rows,
    activeSymbol,
    columns,
    columnWidths,
    sort,
    canSort,
    canRestore,
    canAddSymbol,
    canDeleteSymbols,
    onDeleteSymbol,
    onSelectSymbol,
    onContextMenu,
    onColumnWidthsChange,
    onSort,
    onRestoreSort,
    onAddSymbol,
    onDeleteSection,
    onToggleSection,
  }: Props = $props();

  type WidthKey = keyof WatchlistColumnWidths;

  const dataColumns: readonly {
    key: WatchlistColumnKey;
    label: string;
    name: string;
    title?: string;
  }[] = [
    { key: "last", label: "Last", name: "Last" },
    { key: "change", label: "Chg", name: "Change" },
    { key: "changePercent", label: "Chg%", name: "Change percent" },
    {
      key: "turnover",
      label: "Turnover",
      name: "Turnover",
      title: "Turnover (₹ crore)",
    },
  ];
  const widthVariables: Record<WatchlistColumnKey, string> = {
    last: "--atlas-watchlist-last",
    change: "--atlas-watchlist-change",
    changePercent: "--atlas-watchlist-change-percent",
    turnover: "--atlas-watchlist-turnover",
  };
  const minWidths: WatchlistColumnWidths = {
    symbol: 80,
    last: 44,
    change: 44,
    changePercent: 44,
    turnover: 44,
  };

  let widths = $state<WatchlistColumnWidths>({
    ...DEFAULT_WATCHLIST_SETTINGS.columnWidths,
  });
  let dragging = $state(false);
  let hoveredBoundary = $state<string | null>(null);
  let visibleColumns = $derived(dataColumns.filter((column) => columns[column.key]));
  let gridTemplate = $derived.by(() => {
    const tracks = ["minmax(0, var(--atlas-watchlist-symbol))"];
    for (const column of visibleColumns) {
      tracks.push(`minmax(0, var(${widthVariables[column.key]}))`);
    }
    return tracks.join(" ");
  });

  $effect(() => {
    if (dragging) return;
    widths = { ...columnWidths };
  });

  function ariaSort(key: WatchlistSortKey): "ascending" | "descending" | "none" {
    if (sort?.key !== key) return "none";
    return sort.direction === "asc" ? "ascending" : "descending";
  }

  function rowKey(row: WatchlistRow): string {
    return row.kind === "section" ? `s:${row.key}` : `r:${row.key}`;
  }

  function startSymbolResize(event: PointerEvent): void {
    const first = visibleColumns[0];
    if (!first) return;
    startResize("symbol", first.key, event);
  }

  function startColumnResize(column: WatchlistColumnKey, index: number, event: PointerEvent): void {
    const next = visibleColumns[index + 1];
    if (!next) return;
    startResize(column, next.key, event);
  }

  function setBoundary(key: string | null): void {
    if (dragging && key === null) return;
    hoveredBoundary = key;
  }

  function startResize(leftKey: WidthKey, rightKey: WatchlistColumnKey, event: PointerEvent): void {
    event.preventDefault();
    event.stopPropagation();

    const doc = (event.currentTarget as HTMLElement).ownerDocument;
    const measured: WatchlistColumnWidths = { ...widths };
    for (const cell of doc.querySelectorAll<HTMLElement>(
      ".atlas-watchlist__columns [data-column]",
    )) {
      const key = cell.dataset.column as WidthKey;
      measured[key] = cell.getBoundingClientRect().width;
    }

    const startX = event.clientX;
    const boundaryWidth = measured[leftKey] + measured[rightKey];

    dragging = true;
    hoveredBoundary = leftKey;
    widths = { ...measured };

    const onPointerMove = (move: PointerEvent) => {
      const left = Math.min(
        Math.max(measured[leftKey] + move.clientX - startX, minWidths[leftKey]),
        boundaryWidth - minWidths[rightKey],
      );
      widths = {
        ...measured,
        [leftKey]: left,
        [rightKey]: boundaryWidth - left,
      };
    };

    const onPointerUp = () => {
      doc.removeEventListener("pointermove", onPointerMove);
      doc.removeEventListener("pointerup", onPointerUp);
      doc.removeEventListener("pointercancel", onPointerUp);
      dragging = false;
      hoveredBoundary = null;
      onColumnWidthsChange({
        symbol: widths.symbol,
        last: widths.last,
        change: widths.change,
        changePercent: widths.changePercent,
        turnover: widths.turnover,
      });
    };

    doc.addEventListener("pointermove", onPointerMove);
    doc.addEventListener("pointerup", onPointerUp);
    doc.addEventListener("pointercancel", onPointerUp);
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

<div
  class="atlas-watchlist__main"
  style:--atlas-watchlist-columns={gridTemplate}
  style:--atlas-watchlist-symbol={`${widths.symbol}fr`}
  style:--atlas-watchlist-last={`${widths.last}fr`}
  style:--atlas-watchlist-change={`${widths.change}fr`}
  style:--atlas-watchlist-change-percent={`${widths.changePercent}fr`}
  style:--atlas-watchlist-turnover={`${widths.turnover}fr`}
>
  {#if status === "loading"}
    <div class="atlas-watchlist__state">Loading watchlist…</div>
  {:else if status === "error"}
    <div class="atlas-watchlist__state">{error}</div>
  {:else if status === "empty"}
    <div class="atlas-watchlist__state">No watchlists available.</div>
  {:else if status === "no-active"}
    <div class="atlas-watchlist__state">No active watchlist.</div>
  {:else}
    <div class="atlas-watchlist__grid-lines" aria-hidden="true">
      <span class="atlas-watchlist__grid-line-cell">
        {#if visibleColumns.length}
          <span class="atlas-watchlist__grid-line" class:is-active={hoveredBoundary === "symbol"}
          ></span>
        {/if}
      </span>
      {#each visibleColumns as column, index (column.key)}
        <span class="atlas-watchlist__grid-line-cell">
          {#if visibleColumns.length > index + 1}
            <span
              class="atlas-watchlist__grid-line"
              class:is-active={hoveredBoundary === column.key}
            ></span>
          {/if}
        </span>
      {/each}
    </div>

    <div class="atlas-watchlist__columns" class:has-sort-restore={canRestore} role="row">
      <button
        class="atlas-watchlist__color-sort"
        class:is-active={sort?.key === "color"}
        type="button"
        aria-label="Sort by color"
        title={sort?.key === "color"
          ? `Sorted by color (${sort.direction === "asc" ? "uncolored first" : "colored first"}). Click to ${
              sort.direction === "asc" ? "reverse" : "unsort"
            }.`
          : "Sort by color"}
        disabled={!canSort}
        onclick={() => onSort("color")}
      >
        <ColorRibbon color={null} />
        {#if sort?.key === "color"}
          <span class="atlas-watchlist__color-sort-arrow" aria-hidden="true">
            {sort.direction === "asc" ? "↑" : "↓"}
          </span>
        {/if}
      </button>
      <span
        class="atlas-watchlist__column"
        role="columnheader"
        tabindex="-1"
        data-column="symbol"
        aria-sort={ariaSort("symbol")}
      >
        <button
          class="atlas-watchlist__column-sort"
          type="button"
          aria-label="Sort by Symbol"
          disabled={!canSort}
          onclick={() => onSort("symbol")}
        >
          <span>Symbol</span>
          {#if sort?.key === "symbol"}
            <span class="atlas-watchlist__sort-arrow" aria-hidden="true">
              {sort.direction === "asc" ? "↑" : "↓"}
            </span>
          {/if}
        </button>
        {#if visibleColumns.length}
          <button
            class="atlas-watchlist__column-resizer"
            type="button"
            aria-label="Resize Symbol column"
            title="Drag to resize"
            onpointerenter={() => setBoundary("symbol")}
            onpointerleave={() => setBoundary(null)}
            onpointerdown={startSymbolResize}
          ></button>
        {/if}
      </span>
      {#each visibleColumns as column, index (column.key)}
        <span
          class="atlas-watchlist__column is-right"
          role="columnheader"
          tabindex="-1"
          data-column={column.key}
          title={column.title}
          aria-sort={ariaSort(column.key)}
        >
          <button
            class="atlas-watchlist__column-sort"
            type="button"
            aria-label={`Sort by ${column.name}`}
            disabled={!canSort}
            onclick={() => onSort(column.key)}
          >
            <span>{column.label}</span>
            {#if sort?.key === column.key}
              <span class="atlas-watchlist__sort-arrow" aria-hidden="true">
                {sort.direction === "asc" ? "↑" : "↓"}
              </span>
            {/if}
          </button>
          {#if visibleColumns.length > index + 1}
            <button
              class="atlas-watchlist__column-resizer"
              type="button"
              aria-label={`Resize ${column.name} column`}
              title="Drag to resize"
              onpointerenter={() => setBoundary(column.key)}
              onpointerleave={() => setBoundary(null)}
              onpointerdown={(event) => startColumnResize(column.key, index, event)}
            ></button>
          {/if}
        </span>
      {/each}
      {#if canRestore}
        <button
          class="atlas-watchlist__sort-restore"
          type="button"
          aria-label="Restore watchlist order"
          title="Restore previous order"
          onclick={onRestoreSort}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"
              fill="none"
              stroke="currentColor"
              stroke-width="1.7"
              stroke-linecap="round"
              stroke-linejoin="round"
            ></path>
            <path
              d="M3 3v5h5"
              fill="none"
              stroke="currentColor"
              stroke-width="1.7"
              stroke-linecap="round"
              stroke-linejoin="round"
            ></path>
          </svg>
        </button>
      {/if}
    </div>

    <div class="atlas-watchlist__rows" id="atlas-watchlist-rows">
      {#if rows.length === 0}
        <div class="atlas-watchlist__state is-empty">
          <span>This watchlist is empty.</span>
          {#if canAddSymbol}
            <button class="atlas-watchlist__empty-action" type="button" onclick={onAddSymbol}>
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path
                  d="M8 3v10M3 8h10"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                ></path>
              </svg>
              <span>Add symbol</span>
            </button>
          {/if}
        </div>
      {:else}
        {#each rows as row (rowKey(row))}
          {#if row.kind === "section"}
            <WatchlistSection
              sectionKey={row.key}
              title={row.title}
              collapsed={row.collapsed}
              onToggle={onToggleSection}
              onDelete={onDeleteSection}
            />
          {:else if !row.hidden}
            <WatchlistRowView
              symbol={row.symbol}
              {activeSymbol}
              {columns}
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
