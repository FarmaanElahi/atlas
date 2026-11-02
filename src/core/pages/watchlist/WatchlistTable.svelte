<script lang="ts">
  import {
    DEFAULT_WATCHLIST_SETTINGS,
    type WatchlistColumnWidths,
  } from "@atlas/core/lib/watchlist/watchlist";
  import WatchlistRowView from "./WatchlistRow.svelte";
  import WatchlistSection from "./WatchlistSection.svelte";
  import type { WatchlistRow, WatchlistStatus } from "./types";

  interface Props {
    status: WatchlistStatus;
    error: string;
    rows: WatchlistRow[];
    activeSymbol: string | null;
    showLogos: boolean;
    showQuotes: boolean;
    columnWidths: WatchlistColumnWidths;
    canDeleteSymbols: boolean;
    onDeleteSymbol: (symbol: string) => void;
    onSelectSymbol: (symbol: string) => void;
    onContextMenu: (event: MouseEvent, symbol: string) => void;
    onColumnWidthsChange: (widths: WatchlistColumnWidths) => void;
    onToggleSection: (key: string) => void;
  }

  let {
    status,
    error,
    rows,
    activeSymbol,
    showLogos,
    showQuotes,
    columnWidths,
    canDeleteSymbols,
    onDeleteSymbol,
    onSelectSymbol,
    onContextMenu,
    onColumnWidthsChange,
    onToggleSection,
  }: Props = $props();

  const boundaries = [
    ["symbol", "last"],
    ["last", "change"],
    ["change", "changePercent"],
  ] as const;
  const minWidths: WatchlistColumnWidths = {
    symbol: 80,
    last: 44,
    change: 44,
    changePercent: 44,
  };

  let widths = $state<WatchlistColumnWidths>({
    ...DEFAULT_WATCHLIST_SETTINGS.columnWidths,
  });
  let dragging = $state(false);

  $effect(() => {
    if (dragging) return;
    widths = { ...columnWidths };
  });

  function rowKey(row: WatchlistRow): string {
    return row.kind === "section" ? `s:${row.key}` : `r:${row.key}`;
  }

  function startResize(boundary: 0 | 1 | 2, event: PointerEvent): void {
    if (!showQuotes) return;

    event.preventDefault();
    event.stopPropagation();

    const doc = (event.currentTarget as HTMLElement).ownerDocument;
    const [symbolCell, lastCell, changeCell, changePercentCell] = [
      ...doc.querySelectorAll<HTMLElement>(".atlas-watchlist__columns .atlas-watchlist__column"),
    ];
    if (!symbolCell || !lastCell || !changeCell || !changePercentCell) return;

    const measured: WatchlistColumnWidths = {
      symbol: symbolCell.getBoundingClientRect().width,
      last: lastCell.getBoundingClientRect().width,
      change: changeCell.getBoundingClientRect().width,
      changePercent: changePercentCell.getBoundingClientRect().width,
    };
    const [leftKey, rightKey] = boundaries[boundary];
    const startX = event.clientX;
    const boundaryWidth = measured[leftKey] + measured[rightKey];

    dragging = true;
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
      onColumnWidthsChange({
        symbol: widths.symbol,
        last: widths.last,
        change: widths.change,
        changePercent: widths.changePercent,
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
  style:--atlas-watchlist-symbol={`${widths.symbol}fr`}
  style:--atlas-watchlist-last={`${widths.last}fr`}
  style:--atlas-watchlist-change={`${widths.change}fr`}
  style:--atlas-watchlist-change-percent={`${widths.changePercent}fr`}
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
    <div class="atlas-watchlist__columns" class:is-no-quotes={!showQuotes}>
      <span class="atlas-watchlist__column">
        Symbol
        {#if showQuotes}
          <button
            class="atlas-watchlist__column-resizer"
            type="button"
            aria-label="Resize Symbol column"
            title="Drag to resize"
            onpointerdown={(event) => startResize(0, event)}
          ></button>
        {/if}
      </span>
      {#if showQuotes}
        <span class="atlas-watchlist__column is-right">
          Last
          <button
            class="atlas-watchlist__column-resizer"
            type="button"
            aria-label="Resize Last column"
            title="Drag to resize"
            onpointerdown={(event) => startResize(1, event)}
          ></button>
        </span>
        <span class="atlas-watchlist__column is-right">
          Chg
          <button
            class="atlas-watchlist__column-resizer"
            type="button"
            aria-label="Resize Chg column"
            title="Drag to resize"
            onpointerdown={(event) => startResize(2, event)}
          ></button>
        </span>
        <span class="atlas-watchlist__column is-right">Chg%</span>
      {/if}
      <span aria-hidden="true"></span>
    </div>

    <div class="atlas-watchlist__rows" id="atlas-watchlist-rows">
      {#if rows.length === 0}
        <div class="atlas-watchlist__state">This watchlist is empty.</div>
      {:else}
        {#each rows as row (rowKey(row))}
          {#if row.kind === "section"}
            <WatchlistSection
              sectionKey={row.key}
              title={row.title}
              collapsed={row.collapsed}
              onToggle={onToggleSection}
            />
          {:else if !row.hidden}
            <WatchlistRowView
              symbol={row.symbol}
              {activeSymbol}
              {showLogos}
              {showQuotes}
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
