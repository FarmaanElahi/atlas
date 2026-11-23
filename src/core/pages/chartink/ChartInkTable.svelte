<script lang="ts">
  import { Button } from "@ui-sdk/svelte/button";
  import { Progress, ProgressIndicator, ProgressTrack } from "@ui-sdk/svelte/progress";
  import { navigateTableRows } from "@atlas/core/components/table/navigate-rows";
  import type { ScanColumn, ScanRow } from "@atlas/core/lib/chartink/types";
  import { normalizeHalalSymbol } from "@atlas/core/lib/halal/parser";
  import type { HalalStockResult } from "@atlas/core/lib/halal/types";
  import type { PlatformSymbol } from "@atlas/core/lib/earnings/types";
  import {
    ScrollArea,
    ScrollAreaContent,
    ScrollAreaScrollbar,
    ScrollAreaThumb,
    ScrollAreaViewport,
  } from "@ui-sdk/svelte/scroll-area";
  import ChartInkRow from "./ChartInkRow.svelte";
  import type { ChartInkSortState } from "./sort";

  interface Props {
    status: "idle" | "loading" | "ready" | "error";
    error: string | null;
    columns: ScanColumn[];
    rows: ScanRow[];
    sort: ChartInkSortState | null;
    halalStatuses: Readonly<Record<string, HalalStockResult>>;
    earningsDates: Readonly<Record<string, string>>;
    selected: PlatformSymbol | null;
    hasActiveScan: boolean;
    columnWidths: Record<string, number>;
    emptyLabel: string;
    onSort: (key: string) => void;
    onSelect: (row: ScanRow) => void;
    onRetry: () => void;
    onColumnWidthsChange: (widths: Record<string, number>) => void;
  }

  let {
    status,
    error,
    columns,
    rows,
    sort,
    halalStatuses,
    earningsDates,
    selected,
    hasActiveScan,
    columnWidths,
    emptyLabel,
    onSort,
    onSelect,
    onRetry,
    onColumnWidthsChange,
  }: Props = $props();

  const SYMBOL_MIN_WIDTH = 80;
  const COLUMN_MIN_WIDTH = 44;

  let widths = $state<Record<string, number>>({});
  let dragging = $state(false);
  let hoveredBoundary = $state<string | null>(null);

  let savedWidths = $derived.by(() => {
    const next: Record<string, number> = {
      symbol: positiveWidth(columnWidths.symbol) ?? 120,
    };
    for (const column of columns) {
      next[column.key] = positiveWidth(columnWidths[column.key]) ?? defaultWidth(column);
    }
    return next;
  });

  let gridTemplate = $derived(
    [
      `minmax(${SYMBOL_MIN_WIDTH}px, ${widths.symbol ?? 120}fr)`,
      ...columns.map(
        (column) =>
          `minmax(${columnMinWidth(column)}px, ${widths[column.key] ?? defaultWidth(column)}fr)`,
      ),
    ].join(" "),
  );
  let minWidth = $derived(
    SYMBOL_MIN_WIDTH +
      columns.reduce((sum, column) => sum + columnMinWidth(column), 0) +
      columns.length * 6 +
      26,
  );

  $effect(() => {
    if (dragging) return;
    widths = { ...savedWidths };
  });

  function positiveWidth(value: number | undefined): number | null {
    return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
  }

  function defaultWidth(column: ScanColumn): number {
    if (column.kind === "percent") return 62;
    if (column.kind === "volume") return 68;
    if (column.kind === "number") return 62;
    return 100;
  }

  function columnMinWidth(column: ScanColumn): number {
    return column.kind === "text" ? 80 : COLUMN_MIN_WIDTH;
  }

  function minWidthFor(key: string): number {
    return key === "symbol" ? SYMBOL_MIN_WIDTH : COLUMN_MIN_WIDTH;
  }

  function isSelected(row: ScanRow): boolean {
    return (
      !!selected &&
      !!row.platform &&
      selected.exchange === row.platform.exchange &&
      selected.tradingSymbol === row.platform.tradingSymbol
    );
  }

  function sortMark(key: string): string {
    if (sort?.key !== key) return "";
    return sort.direction === "asc" ? "↑" : "↓";
  }

  function navigate(event: KeyboardEvent): void {
    const next = navigateTableRows(event, {
      containerSelector: ".atlas-chartink__rows",
      rowSelector: ".atlas-chartink__row",
    });
    if (!next) return;

    next.focus();
    const key = next.dataset.rowKey;
    if (!key) return;
    const target = rows.find((row) => row.key === key);
    if (target) onSelect(target);
  }

  function setBoundary(key: string | null): void {
    if (dragging && key === null) return;
    hoveredBoundary = key;
  }

  function startSymbolResize(event: PointerEvent): void {
    const first = columns[0];
    if (!first) return;
    startResize("symbol", first.key, event);
  }

  function startColumnResize(column: ScanColumn, index: number, event: PointerEvent): void {
    const next = columns[index + 1];
    if (!next) return;
    startResize(column.key, next.key, event);
  }

  function startResize(leftKey: string, rightKey: string, event: PointerEvent): void {
    event.preventDefault();
    event.stopPropagation();

    const doc = (event.currentTarget as HTMLElement).ownerDocument;
    const measured: Record<string, number> = { ...widths };
    for (const cell of doc.querySelectorAll<HTMLElement>(
      ".atlas-chartink__columns [data-column]",
    )) {
      const key = cell.dataset.column;
      if (key) measured[key] = cell.getBoundingClientRect().width;
    }

    const startX = event.clientX;
    const leftStart = measured[leftKey] ?? 0;
    const rightStart = measured[rightKey] ?? 0;
    const boundaryWidth = leftStart + rightStart;

    dragging = true;
    hoveredBoundary = leftKey;
    widths = { ...measured };

    const onPointerMove = (move: PointerEvent) => {
      const left = Math.min(
        Math.max(leftStart + move.clientX - startX, minWidthFor(leftKey)),
        boundaryWidth - minWidthFor(rightKey),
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
      onColumnWidthsChange({ ...widths });
    };

    doc.addEventListener("pointermove", onPointerMove);
    doc.addEventListener("pointerup", onPointerUp);
    doc.addEventListener("pointercancel", onPointerUp);
  }
</script>

<div class="atlas-chartink__main">
  {#if !hasActiveScan}
    <div class="atlas-chartink__state">Add a ChartInk scan to get started.</div>
  {:else if (status === "loading" || status === "idle") && rows.length === 0}
    <div class="atlas-chartink__state">
      <Progress aria-label="Running the scan">
        <ProgressTrack><ProgressIndicator /></ProgressTrack>
      </Progress>
      <span>Running the scan…</span>
    </div>
  {:else if status === "error" && rows.length === 0}
    <div class="atlas-chartink__state atlas-chartink__state--error">
      <span>{error ?? "Could not run this scan."}</span>
      <Button class="atlas-watchlist__empty-action" onclick={onRetry}>Retry</Button>
    </div>
  {:else}
    <ScrollArea class="atlas-chartink__table-scroll atlas-table-scroll">
      <ScrollAreaViewport class="atlas-chartink__viewport">
        <ScrollAreaContent class="atlas-chartink__content">
          <div
            class="atlas-chartink__table"
            style:--atlas-chartink-columns={gridTemplate}
            style:--atlas-chartink-min-width={`${minWidth}px`}
          >
            <div class="atlas-chartink__columns" role="row">
              <div class="atlas-chartink__grid-lines" aria-hidden="true">
                <span class="atlas-chartink__grid-line-cell">
                  {#if columns.length}
                    <span
                      class="atlas-chartink__grid-line"
                      class:is-active={hoveredBoundary === "symbol"}
                    ></span>
                  {/if}
                </span>
                {#each columns as column, index (column.key)}
                  <span class="atlas-chartink__grid-line-cell">
                    {#if columns.length > index + 1}
                      <span
                        class="atlas-chartink__grid-line"
                        class:is-active={hoveredBoundary === column.key}
                      ></span>
                    {/if}
                  </span>
                {/each}
              </div>

              <span class="atlas-chartink__column" data-column="symbol">
                <button
                  class="atlas-chartink__column-sort"
                  class:is-sorted={sort?.key === "symbol"}
                  type="button"
                  onclick={() => onSort("symbol")}
                >
                  <span>Symbol</span>
                  <span class="atlas-chartink__sort-arrow">{sortMark("symbol")}</span>
                </button>
                {#if columns.length}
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

              {#each columns as column, index (column.key)}
                <span
                  class="atlas-chartink__column is-right"
                  data-column={column.key}
                  title={column.label}
                >
                  <button
                    class="atlas-chartink__column-sort is-right"
                    class:is-sorted={sort?.key === column.key}
                    type="button"
                    onclick={() => onSort(column.key)}
                  >
                    <span>{column.label}</span>
                    <span class="atlas-chartink__sort-arrow">{sortMark(column.key)}</span>
                  </button>
                  {#if columns.length > index + 1}
                    <button
                      class="atlas-watchlist__column-resizer"
                      type="button"
                      aria-label={`Resize ${column.label} column`}
                      title="Drag to resize"
                      onpointerenter={() => setBoundary(column.key)}
                      onpointerleave={() => setBoundary(null)}
                      onpointerdown={(event) => startColumnResize(column, index, event)}
                    ></button>
                  {/if}
                </span>
              {/each}
            </div>

            <div class="atlas-chartink__rows" role="rowgroup">
              {#if rows.length === 0}
                <div class="atlas-chartink__state">{emptyLabel}</div>
              {:else}
                {#each rows as row (row.key)}
                  <div class="atlas-chartink__row-wrap" class:is-selected={isSelected(row)}>
                    <ChartInkRow
                      {row}
                      {columns}
                      selected={isSelected(row)}
                      halalStatus={halalStatuses[normalizeHalalSymbol(row.tradingSymbol) ?? ""] ??
                        null}
                      earningsDate={earningsDates[row.tradingSymbol] ?? null}
                      {onSelect}
                      onNavigate={navigate}
                    />
                  </div>
                {/each}
              {/if}
            </div>
          </div>
        </ScrollAreaContent>
      </ScrollAreaViewport>
      <ScrollAreaScrollbar orientation="vertical">
        <ScrollAreaThumb />
      </ScrollAreaScrollbar>
      <ScrollAreaScrollbar orientation="horizontal">
        <ScrollAreaThumb />
      </ScrollAreaScrollbar>
    </ScrollArea>
  {/if}
</div>
