<script lang="ts">
  import { SvelteMap } from "svelte/reactivity";
  import { navigateTableRows } from "@atlas/core/components/table/navigate-rows";
  import type { EarningsEvent, PlatformSymbol } from "@atlas/core/lib/earnings/types";
  import { normalizeHalalSymbol } from "@atlas/core/lib/halal/parser";
  import type { HalalStockResult } from "@atlas/core/lib/halal/types";
  import EarningsRow from "./EarningsRow.svelte";
  import EarningsSection from "./EarningsSection.svelte";
  import type { EarningsSectionView, EarningsViewStatus } from "./types";
  import { earningsEventKey, samePlatformSymbol } from "./types";

  interface Props {
    status: EarningsViewStatus;
    error: string;
    query: string;
    sections: EarningsSectionView[];
    selected: PlatformSymbol | null;
    halalStatuses: Readonly<Record<string, HalalStockResult>>;
    onToggleSection: (dateKey: string) => void;
    onSelectEvent: (event: EarningsEvent) => void;
    onRetry: () => void;
    onClearFilter: () => void;
  }

  let {
    status,
    error,
    query,
    sections,
    selected,
    halalStatuses,
    onToggleSection,
    onSelectEvent,
    onRetry,
    onClearFilter,
  }: Props = $props();

  let eventsByKey = $derived.by(() => {
    const map = new SvelteMap<string, EarningsEvent>();
    for (const section of sections) {
      for (const event of section.events) map.set(earningsEventKey(event), event);
    }
    return map;
  });

  function navigate(event: KeyboardEvent): void {
    const next = navigateTableRows(event, {
      containerSelector: ".atlas-earnings__rows",
      rowSelector: ".atlas-earnings__row",
    });
    if (!next) return;

    next.focus();
    const key = next.dataset.eventKey;
    const target = key ? eventsByKey.get(key) : undefined;
    if (target) onSelectEvent(target);
  }
</script>

<div class="atlas-watchlist__main atlas-earnings__main">
  <div class="atlas-watchlist__columns atlas-earnings__columns" role="row">
    <span class="atlas-watchlist__column" role="columnheader" data-column="symbol">
      <span class="atlas-earnings__column-label">Symbol</span>
    </span>
    <span class="atlas-watchlist__column is-right" role="columnheader" data-column="change">
      <span class="atlas-earnings__column-label">Chg%</span>
    </span>
    <span class="atlas-watchlist__column is-right" role="columnheader" data-column="status">
      <span class="atlas-earnings__column-label">Status</span>
    </span>
  </div>

  <div
    class="atlas-watchlist__rows atlas-earnings__rows"
    id="atlas-earnings-rows"
    aria-label="Earnings calendar"
  >
    {#if status === "loading"}
      <div class="atlas-watchlist__state">Loading earnings…</div>
    {:else if status === "error"}
      <div class="atlas-watchlist__state is-empty">
        <span>{error || "Could not load the earnings calendar."}</span>
        <button class="atlas-watchlist__empty-action" type="button" onclick={onRetry}>
          Try again
        </button>
      </div>
    {:else if sections.length === 0}
      <div class="atlas-watchlist__state is-empty">
        <span>{query ? "No companies match that filter." : "No earnings scheduled."}</span>
        {#if query}
          <button class="atlas-watchlist__empty-action" type="button" onclick={onClearFilter}>
            Clear filter
          </button>
        {/if}
      </div>
    {:else}
      {#each sections as section (section.dateKey)}
        <EarningsSection
          dateKey={section.dateKey}
          title={section.title}
          count={section.events.length}
          collapsed={section.collapsed}
          onToggle={onToggleSection}
        />
        {#if !section.collapsed}
          {#each section.events as event (earningsEventKey(event))}
            <EarningsRow
              {event}
              selected={samePlatformSymbol(selected, {
                exchange: event.exchange,
                tradingSymbol: event.tradingSymbol,
              })}
              halalStatus={halalStatuses[normalizeHalalSymbol(event.tradingSymbol) ?? ""] ?? null}
              onSelect={onSelectEvent}
              onNavigate={navigate}
            />
          {/each}
        {/if}
      {/each}
    {/if}
  </div>
</div>
