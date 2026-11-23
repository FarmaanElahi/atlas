<script lang="ts">
  import { Accordion } from "@ui-sdk/svelte/accordion";
  import { Button } from "@ui-sdk/svelte/button";
  import ColorRibbon from "@atlas/core/components/color-ribbon/ColorRibbon.svelte";
  import { navigateTableRows } from "@atlas/core/components/table/navigate-rows";
  import type { HalalStockResult } from "@atlas/core/lib/halal/types";
  import {
    DEFAULT_WATCHLIST_SETTINGS,
    type ColorName,
    type WatchlistColumnKey,
    type WatchlistColumnVisibility,
    type WatchlistColumnWidths,
  } from "@atlas/core/lib/watchlist/watchlist";
  import { WATCHLIST_COLUMN_MIN_WIDTHS } from "./layout";
  import {
    ScrollArea,
    ScrollAreaContent,
    ScrollAreaScrollbar,
    ScrollAreaThumb,
    ScrollAreaViewport,
  } from "@ui-sdk/svelte/scroll-area";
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
    colors: ReadonlyMap<string, ColorName>;
    halalStatuses: Readonly<Record<string, HalalStockResult>>;
    earningsDates: Readonly<Record<string, string>>;
    columns: WatchlistColumnVisibility;
    columnWidths: WatchlistColumnWidths;
    sort: WatchlistSortState | null;
    canSort: boolean;
    canRestore: boolean;
    canAddSymbol: boolean;
    canDeleteSymbols: boolean;
    onDeleteSymbol: (symbol: string) => void;
    onSelectSymbol: (symbol: string) => void;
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
    colors,
    halalStatuses,
    earningsDates,
    columns,
    columnWidths,
    sort,
    canSort,
    canRestore,
    canAddSymbol,
    canDeleteSymbols,
    onDeleteSymbol,
    onSelectSymbol,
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
  const minWidths = WATCHLIST_COLUMN_MIN_WIDTHS;

  let widths = $state<WatchlistColumnWidths>({
    ...DEFAULT_WATCHLIST_SETTINGS.columnWidths,
  });
  let dragging = $state(false);
  let hoveredBoundary = $state<string | null>(null);
  let visibleColumns = $derived(dataColumns.filter((column) => columns[column.key]));

  type SectionRow = Extract<WatchlistRow, { kind: "section" }>;
  type SymbolRow = Extract<WatchlistRow, { kind: "symbol" }>;

  // Rows arrive flat: a section header, then its symbols. The Accordion owns
  // one item per section, so a header and its rows open and close together.
  let groups = $derived.by(() => {
    const result: { section: SectionRow | null; symbols: SymbolRow[] }[] = [
      { section: null, symbols: [] },
    ];
    for (const row of rows) {
      if (row.kind === "section") {
        result.push({ section: row, symbols: [] });
      } else {
        result.at(-1)?.symbols.push(row);
      }
    }
    return result;
  });

  let openSections = $derived(
    groups.flatMap((group) =>
      group.section && !group.section.collapsed ? [group.section.key] : [],
    ),
  );

  function onSectionsOpenChange(next: string[]): void {
    for (const group of groups) {
      const section = group.section;
      if (!section) continue;
      const shouldOpen = next.includes(section.key);
      if (shouldOpen === section.collapsed) onToggleSection(section.key);
    }
  }

  let gridTemplate = $derived.by(() => {
    // Keep the same floors the resizer uses. Without them the fr tracks can
    // shrink past a readable price and the text truncates to "22...".
    const tracks = [`minmax(${minWidths.symbol}px, var(--atlas-watchlist-symbol))`];
    for (const column of visibleColumns) {
      tracks.push(`minmax(${minWidths[column.key]}px, var(${widthVariables[column.key]}))`);
    }
    return tracks.join(" ");
  });

  $effect(() => {
    if (dragging) return;
    widths = {
      symbol: Math.max(columnWidths.symbol, minWidths.symbol),
      last: Math.max(columnWidths.last, minWidths.last),
      change: Math.max(columnWidths.change, minWidths.change),
      changePercent: Math.max(columnWidths.changePercent, minWidths.changePercent),
      turnover: Math.max(columnWidths.turnover, minWidths.turnover),
    };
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
      const width = cell.getBoundingClientRect().width;
      if (!(width > 0)) return;
      measured[key] = width;
    }

    const startX = event.clientX;
    const boundaryWidth = measured[leftKey] + measured[rightKey];
    if (!Number.isFinite(boundaryWidth) || boundaryWidth <= 0) return;

    dragging = true;
    hoveredBoundary = leftKey;
    widths = { ...measured };

    const onPointerMove = (move: PointerEvent) => {
      const maxLeft = Math.max(minWidths[leftKey], boundaryWidth - minWidths[rightKey]);
      const left = Math.min(
        Math.max(measured[leftKey] + move.clientX - startX, minWidths[leftKey]),
        maxLeft,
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
    const next = navigateTableRows(event, {
      containerSelector: ".atlas-watchlist__rows",
      rowSelector: ".atlas-watchlist__row",
    });
    if (!next) return;

    next.focus();
    const symbol = next.dataset.symbol;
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

    {#snippet symbolRow(row: SymbolRow)}
      {#if !row.hidden}
        <WatchlistRowView
          symbol={row.symbol}
          {activeSymbol}
          color={colors.get(row.symbol) ?? null}
          halalStatus={halalStatuses[row.symbol] ?? null}
          earningsDate={earningsDates[row.symbol] ?? null}
          {columns}
          canDelete={canDeleteSymbols}
          onDelete={onDeleteSymbol}
          onSelect={onSelectSymbol}
          onNavigate={navigate}
        />
      {/if}
    {/snippet}

    <ScrollArea class="atlas-watchlist__rows atlas-table-scroll" id="atlas-watchlist-rows">
      <ScrollAreaViewport class="atlas-table-scroll__viewport">
        <ScrollAreaContent class="atlas-table-scroll__content atlas-watchlist__content">
          {#if rows.length === 0}
            <div class="atlas-watchlist__state is-empty">
              <span>This watchlist is empty.</span>
              {#if canAddSymbol}
                <Button class="atlas-watchlist__empty-action" onclick={onAddSymbol}>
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
                </Button>
              {/if}
            </div>
          {:else}
            {#each groups[0]?.symbols ?? [] as row (rowKey(row))}
              {@render symbolRow(row)}
            {/each}

            {#if groups.length > 1}
              <Accordion
                class="atlas-watchlist__accordion"
                multiple
                value={openSections}
                onValueChange={onSectionsOpenChange}
              >
                {#each groups.slice(1) as group (group.section?.key)}
                  {#if group.section}
                    <WatchlistSection
                      sectionKey={group.section.key}
                      title={group.section.title}
                      onDelete={onDeleteSection}
                    >
                      {#each group.symbols as row (rowKey(row))}
                        {@render symbolRow(row)}
                      {/each}
                    </WatchlistSection>
                  {/if}
                {/each}
              </Accordion>
            {/if}
          {/if}
        </ScrollAreaContent>
      </ScrollAreaViewport>
      <ScrollAreaScrollbar orientation="vertical">
        <ScrollAreaThumb />
      </ScrollAreaScrollbar>
    </ScrollArea>
  {/if}
</div>
