<script lang="ts">
  import type { ScanColumn, ScanRow } from "@atlas/core/lib/chartink/types";
  import type { PlatformSymbol } from "@atlas/core/lib/earnings/types";
  import ChartInkRow from "./ChartInkRow.svelte";
  import type { ChartInkSortState } from "./sort";

  interface Props {
    status: "idle" | "loading" | "ready" | "error";
    error: string | null;
    columns: ScanColumn[];
    rows: ScanRow[];
    sort: ChartInkSortState | null;
    selected: PlatformSymbol | null;
    hasActiveScan: boolean;
    onSort: (key: string) => void;
    onSelect: (row: ScanRow) => void;
    onRetry: () => void;
  }

  let {
    status,
    error,
    columns,
    rows,
    sort,
    selected,
    hasActiveScan,
    onSort,
    onSelect,
    onRetry,
  }: Props = $props();

  let widths = $derived(
    columns.map((column) =>
      column.kind === "percent"
        ? 62
        : column.kind === "volume"
          ? 68
          : column.kind === "number"
            ? 62
            : 100,
    ),
  );
  let gridTemplate = $derived(
    ["minmax(120px, 1fr)", ...widths.map((width) => `minmax(${width}px, max-content)`)].join(" "),
  );
  let minWidth = $derived(
    120 + widths.reduce((sum, width) => sum + width, 0) + columns.length * 6 + 26,
  );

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
</script>

<div class="atlas-chartink__main">
  {#if !hasActiveScan}
    <div class="atlas-chartink__state">Add a ChartInk scan to get started.</div>
  {:else if (status === "loading" || status === "idle") && rows.length === 0}
    <div class="atlas-chartink__state">Running the scan…</div>
  {:else if status === "error" && rows.length === 0}
    <div class="atlas-chartink__state atlas-chartink__state--error">
      <span>{error ?? "Could not run this scan."}</span>
      <button class="atlas-watchlist__empty-action" type="button" onclick={onRetry}> Retry </button>
    </div>
  {:else}
    <div class="atlas-chartink__table-scroll">
      <div
        class="atlas-chartink__table"
        style:--atlas-chartink-columns={gridTemplate}
        style:--atlas-chartink-min-width={`${minWidth}px`}
      >
        <div class="atlas-chartink__columns" role="row">
          <button
            class="atlas-chartink__column-sort"
            class:is-sorted={sort?.key === "symbol"}
            type="button"
            onclick={() => onSort("symbol")}
          >
            <span>Symbol</span>
            <span class="atlas-chartink__sort-arrow">{sortMark("symbol")}</span>
          </button>
          {#each columns as column (column.key)}
            <button
              class="atlas-chartink__column-sort is-right"
              class:is-sorted={sort?.key === column.key}
              type="button"
              title={column.label}
              onclick={() => onSort(column.key)}
            >
              <span>{column.label}</span>
              <span class="atlas-chartink__sort-arrow">{sortMark(column.key)}</span>
            </button>
          {/each}
        </div>

        <div class="atlas-chartink__rows" role="rowgroup">
          {#if rows.length === 0}
            <div class="atlas-chartink__state">No matches in this scan.</div>
          {:else}
            {#each rows as row (row.key)}
              <div class="atlas-chartink__row-wrap" class:is-selected={isSelected(row)}>
                <ChartInkRow {row} {columns} selected={isSelected(row)} {onSelect} />
              </div>
            {/each}
          {/if}
        </div>
      </div>
    </div>
  {/if}
</div>
