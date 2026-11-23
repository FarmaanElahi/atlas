<script lang="ts">
  import { Accordion } from "@ui-sdk/svelte/accordion";
  import { Progress, ProgressIndicator, ProgressTrack } from "@ui-sdk/svelte/progress";
  import { Button } from "@ui-sdk/svelte/button";
  import { SvelteMap } from "svelte/reactivity";
  import { navigateTableRows } from "@atlas/core/components/table/navigate-rows";
  import type { EarningsEvent, PlatformSymbol } from "@atlas/core/lib/earnings/types";
  import { normalizeHalalSymbol } from "@atlas/core/lib/halal/parser";
  import type { HalalStockResult } from "@atlas/core/lib/halal/types";
  import {
    ScrollArea,
    ScrollAreaContent,
    ScrollAreaScrollbar,
    ScrollAreaThumb,
    ScrollAreaViewport,
  } from "@ui-sdk/svelte/scroll-area";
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

  let openSections = $derived(
    sections.filter((section) => !section.collapsed).map((section) => section.dateKey),
  );

  function onSectionsOpenChange(next: string[]): void {
    for (const section of sections) {
      const shouldOpen = next.includes(section.dateKey);
      if (shouldOpen === section.collapsed) onToggleSection(section.dateKey);
    }
  }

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

  <ScrollArea class="atlas-watchlist__rows atlas-earnings__rows atlas-table-scroll">
    <ScrollAreaViewport
      class="atlas-table-scroll__viewport"
      id="atlas-earnings-rows"
      role="region"
      aria-label="Earnings calendar"
    >
      <ScrollAreaContent class="atlas-table-scroll__content">
        {#if status === "loading"}
          <div class="atlas-watchlist__state">
            <Progress aria-label="Loading earnings">
              <ProgressTrack><ProgressIndicator /></ProgressTrack>
            </Progress>
            <span>Loading earnings…</span>
          </div>
        {:else if status === "error"}
          <div class="atlas-watchlist__state is-empty">
            <span>{error || "Could not load the earnings calendar."}</span>
            <Button class="atlas-watchlist__empty-action" onclick={onRetry}>Try again</Button>
          </div>
        {:else if sections.length === 0}
          <div class="atlas-watchlist__state is-empty">
            <span>{query ? "No companies match that filter." : "No earnings scheduled."}</span>
            {#if query}
              <Button class="atlas-watchlist__empty-action" onclick={onClearFilter}>
                Clear filter
              </Button>
            {/if}
          </div>
        {:else}
          <Accordion
            class="atlas-earnings__accordion"
            multiple
            value={openSections}
            onValueChange={onSectionsOpenChange}
          >
            {#each sections as section (section.dateKey)}
              <EarningsSection
                dateKey={section.dateKey}
                title={section.title}
                count={section.events.length}
              >
                {#each section.events as event (earningsEventKey(event))}
                  <EarningsRow
                    {event}
                    selected={samePlatformSymbol(selected, {
                      exchange: event.exchange,
                      tradingSymbol: event.tradingSymbol,
                    })}
                    halalStatus={halalStatuses[normalizeHalalSymbol(event.tradingSymbol) ?? ""] ??
                      null}
                    onSelect={onSelectEvent}
                    onNavigate={navigate}
                  />
                {/each}
              </EarningsSection>
            {/each}
          </Accordion>
        {/if}
      </ScrollAreaContent>
    </ScrollAreaViewport>
    <ScrollAreaScrollbar orientation="vertical">
      <ScrollAreaThumb />
    </ScrollAreaScrollbar>
  </ScrollArea>
</div>
