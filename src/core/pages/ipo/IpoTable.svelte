<script lang="ts">
  import { Button } from "@ui-sdk/svelte/button";
  import { Progress, ProgressIndicator, ProgressTrack } from "@ui-sdk/svelte/progress";
  import type { IpoColumnKey } from "@atlas/core/lib/ipo/columns";
  import {
    IPO_COLUMN_DEFAULT_WIDTHS,
    IPO_COLUMN_MIN_WIDTH,
    IPO_COLUMNS,
  } from "@atlas/core/lib/ipo/columns";
  import { navigateTableRows } from "@atlas/core/components/table/navigate-rows";
  import type { IpoRow as IpoRowData } from "@atlas/core/lib/ipo/types";
  import {
    ScrollArea,
    ScrollAreaContent,
    ScrollAreaScrollbar,
    ScrollAreaThumb,
    ScrollAreaViewport,
  } from "@ui-sdk/svelte/scroll-area";
  import IpoRow from "./IpoRow.svelte";
  import type { IpoSortKey, IpoSortState } from "./sort";

  const SYMBOL_MIN_WIDTH = 80;

  interface Props {
    status: "idle" | "loading" | "ready" | "error";
    error: string | null;
    rows: IpoRowData[];
    columns: readonly IpoColumnKey[];
    columnWidths: Readonly<Record<string, number>>;
    sort: IpoSortState | null;
    selectedKey: string | null;
    onSort: (key: IpoSortKey) => void;
    onSelect: (row: IpoRowData) => void;
    onRetry: () => void;
    onColumnWidthsChange: (widths: Record<string, number>) => void;
  }

  let {
    status,
    error,
    rows,
    columns,
    columnWidths,
    sort,
    selectedKey,
    onSort,
    onSelect,
    onRetry,
    onColumnWidthsChange,
  }: Props = $props();

  let widths = $state<Record<string, number>>({});
  let dragging = $state(false);

  let savedWidths = $derived.by(() => {
    const next: Record<string, number> = {
      symbol: positiveWidth(columnWidths.symbol) ?? 120,
    };
    for (const key of columns) {
      next[key] = positiveWidth(columnWidths[key]) ?? IPO_COLUMN_DEFAULT_WIDTHS[key];
    }
    return next;
  });

  let gridTemplate = $derived(
    [
      `minmax(${SYMBOL_MIN_WIDTH}px, ${widths.symbol ?? 120}fr)`,
      ...columns.map(
        (key) =>
          `minmax(${IPO_COLUMN_MIN_WIDTH}px, ${widths[key] ?? IPO_COLUMN_DEFAULT_WIDTHS[key]}fr)`,
      ),
    ].join(" "),
  );
  let minWidth = $derived(
    SYMBOL_MIN_WIDTH + columns.length * IPO_COLUMN_MIN_WIDTH + columns.length * 6 + 26,
  );

  $effect(() => {
    if (!dragging) widths = { ...savedWidths };
  });

  function positiveWidth(value: number | undefined): number | null {
    return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
  }

  function minWidthFor(key: string): number {
    return key === "symbol" ? SYMBOL_MIN_WIDTH : IPO_COLUMN_MIN_WIDTH;
  }

  function sortMark(key: IpoSortKey): string {
    if (sort?.key !== key) return "";
    return sort.direction === "asc" ? "↑" : "↓";
  }

  function navigate(event: KeyboardEvent): void {
    const next = navigateTableRows(event, {
      containerSelector: ".atlas-ipo__rows",
      rowSelector: ".atlas-ipo__row",
    });
    if (!next) return;

    next.focus();
    const key = next.dataset.rowKey;
    if (!key) return;
    const target = rows.find((row) => row.key === key);
    if (target) onSelect(target);
  }

  function startSymbolResize(event: PointerEvent): void {
    const first = columns[0];
    if (first) startResize("symbol", first, event);
  }

  function startColumnResize(key: IpoColumnKey, index: number, event: PointerEvent): void {
    const next = columns[index + 1];
    if (next) startResize(key, next, event);
  }

  function nudgeResize(leftKey: string, rightKey: IpoColumnKey, event: KeyboardEvent): void {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    event.stopPropagation();

    const delta = event.key === "ArrowRight" ? 8 : -8;
    const leftStart = widths[leftKey] ?? minWidthFor(leftKey);
    const rightStart = widths[rightKey] ?? IPO_COLUMN_DEFAULT_WIDTHS[rightKey];
    const boundary = leftStart + rightStart;
    const left = Math.min(
      Math.max(leftStart + delta, minWidthFor(leftKey)),
      boundary - minWidthFor(rightKey),
    );
    widths = { ...widths, [leftKey]: left, [rightKey]: boundary - left };
    onColumnWidthsChange({ ...widths });
  }

  function startResize(leftKey: string, rightKey: IpoColumnKey, event: PointerEvent): void {
    event.preventDefault();
    event.stopPropagation();

    const doc = (event.currentTarget as HTMLElement).ownerDocument;
    const measured: Record<string, number> = { ...widths };
    for (const cell of doc.querySelectorAll<HTMLElement>(".atlas-ipo__columns [data-column]")) {
      const key = cell.dataset.column;
      if (key) measured[key] = cell.getBoundingClientRect().width;
    }

    const startX = event.clientX;
    const leftStart = measured[leftKey] ?? 0;
    const rightStart = measured[rightKey] ?? 0;
    const boundaryWidth = leftStart + rightStart;

    dragging = true;
    widths = { ...measured };

    const onPointerMove = (move: PointerEvent) => {
      const left = Math.min(
        Math.max(leftStart + move.clientX - startX, minWidthFor(leftKey)),
        boundaryWidth - minWidthFor(rightKey),
      );
      widths = { ...measured, [leftKey]: left, [rightKey]: boundaryWidth - left };
    };

    const onPointerUp = () => {
      doc.removeEventListener("pointermove", onPointerMove);
      doc.removeEventListener("pointerup", onPointerUp);
      doc.removeEventListener("pointercancel", onPointerUp);
      dragging = false;
      onColumnWidthsChange({ ...widths });
    };

    doc.addEventListener("pointermove", onPointerMove);
    doc.addEventListener("pointerup", onPointerUp);
    doc.addEventListener("pointercancel", onPointerUp);
  }
</script>

<div
  class="atlas-watchlist__main atlas-ipo__main"
  style:--atlas-watchlist-columns={gridTemplate}
  style:--atlas-ipo-min-width={`${minWidth}px`}
>
  <div class="atlas-watchlist__columns atlas-ipo__columns" role="row">
    <span class="atlas-watchlist__column" data-column="symbol">
      <button
        class="atlas-watchlist__column-sort"
        class:is-sorted={sort?.key === "symbol"}
        type="button"
        onclick={() => onSort("symbol")}
      >
        <span>Symbol</span>
        <span class="atlas-ipo__sort-arrow">{sortMark("symbol")}</span>
      </button>
      {#if columns.length}
        <button
          class="atlas-watchlist__column-resizer"
          type="button"
          aria-label="Resize Symbol column"
          title="Drag to resize"
          onpointerdown={startSymbolResize}
          onkeydown={(event) => nudgeResize("symbol", columns[0]!, event)}
        ></button>
      {/if}
    </span>

    {#each columns as key, index (key)}
      <span class="atlas-watchlist__column is-right" data-column={key}>
        <button
          class="atlas-watchlist__column-sort is-right"
          class:is-sorted={sort?.key === key}
          type="button"
          onclick={() => onSort(key)}
        >
          <span>{IPO_COLUMNS.find((column) => column.key === key)?.label ?? key}</span>
          <span class="atlas-ipo__sort-arrow">{sortMark(key)}</span>
        </button>
        {#if columns.length > index + 1}
          <button
            class="atlas-watchlist__column-resizer"
            type="button"
            aria-label={`Resize ${key} column`}
            title="Drag to resize"
            onpointerdown={(event) => startColumnResize(key, index, event)}
            onkeydown={(event) => nudgeResize(key, columns[index + 1]!, event)}
          ></button>
        {/if}
      </span>
    {/each}
  </div>

  <ScrollArea class="atlas-watchlist__rows atlas-ipo__rows atlas-table-scroll">
    <ScrollAreaViewport class="atlas-table-scroll__viewport" role="region" aria-label="Listed IPOs">
      <ScrollAreaContent class="atlas-table-scroll__content">
        {#if (status === "loading" || status === "idle") && rows.length === 0}
          <div class="atlas-watchlist__state">
            <Progress aria-label="Loading IPOs">
              <ProgressTrack><ProgressIndicator /></ProgressTrack>
            </Progress>
            <span>Loading IPOs…</span>
          </div>
        {:else if status === "error" && rows.length === 0}
          <div class="atlas-watchlist__state is-empty">
            <span>{error || "Could not load IPOs."}</span>
            <Button class="atlas-watchlist__empty-action" onclick={onRetry}>Try again</Button>
          </div>
        {:else if rows.length === 0}
          <div class="atlas-watchlist__state is-empty">
            <span>No listed IPOs in this range.</span>
          </div>
        {:else}
          {#each rows as row (row.key)}
            <IpoRow
              {row}
              {columns}
              selected={selectedKey === row.key}
              {onSelect}
              onNavigate={navigate}
            />
          {/each}
        {/if}
      </ScrollAreaContent>
    </ScrollAreaViewport>
    <ScrollAreaScrollbar orientation="vertical">
      <ScrollAreaThumb />
    </ScrollAreaScrollbar>
  </ScrollArea>
</div>
