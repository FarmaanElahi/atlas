<script lang="ts">
  import { onMount } from "svelte";
  import HalalStatusDot from "@atlas/core/components/halal/HalalStatusDot.svelte";
  import { formatIstTime } from "@atlas/core/lib/earnings/calendar";
  import type { EarningsEvent, ResolvedPlatformSymbol } from "@atlas/core/lib/earnings/types";
  import type { HalalStockResult } from "@atlas/core/lib/halal/types";
  import type { QuoteData } from "@atlas/types/chart";
  import { earningsEventKey } from "./types";

  interface Props {
    event: EarningsEvent;
    selected: boolean;
    halalStatus: HalalStockResult | null;
    onSelect: (event: EarningsEvent) => void;
    onNavigate: (event: KeyboardEvent) => void;
  }

  let { event, selected, halalStatus, onSelect, onNavigate }: Props = $props();

  let rowElement: HTMLDivElement;
  let visible = $state(false);
  let resolved = $state<ResolvedPlatformSymbol | null>(null);
  let quote = $state<QuoteData | null>(null);
  let logoFailed = $state(false);

  onMount(() => {
    const container = rowElement.closest(".atlas-earnings__rows");
    // The component runs in the top-level realm; the row lives in the chart
    // iframe. Use the iframe's observer for the scroll container.
    const ViewIntersectionObserver = rowElement.ownerDocument.defaultView?.IntersectionObserver;
    if (!ViewIntersectionObserver || !container) {
      visible = true;
      return;
    }

    const observer = new ViewIntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? false;
      },
      { root: container, rootMargin: "160px 0px" },
    );

    observer.observe(rowElement);
    return () => observer.disconnect();
  });

  $effect(() => {
    if (!visible) return;

    const exchange = event.exchange;
    const tradingSymbol = event.tradingSymbol;
    const platformSymbols = window.atlasPlatformSymbols;
    if (!platformSymbols) return;

    let cancelled = false;
    void platformSymbols
      .resolve({ exchange, tradingSymbol })
      .then((next) => {
        if (!cancelled) resolved = next;
      })
      .catch(() => {
        if (!cancelled) resolved = null;
      });

    return () => {
      cancelled = true;
    };
  });

  $effect(() => {
    const hostSymbol = resolved?.hostSymbol;
    quote = null;
    if (!visible || !hostSymbol) return;

    const quotes = window.atlasQuotes;
    if (!quotes) return;

    return quotes.subscribe(hostSymbol, (next) => {
      quote = next.s === "ok" ? next : null;
    });
  });

  let logo = $derived(logoFailed ? null : (resolved?.logoUrls[0] ?? null));
  let changePercent = $derived(numeric(quote?.v?.chp));
  let tone = $derived(toneOf(changePercent));
  let announced = $derived(event.status === "announced");
  let statusLabel = $derived(announced ? filedTime(event.announcedAt) : "Scheduled");
  let rowTitle = $derived(
    [
      `${event.tradingSymbol} — ${event.company}`,
      announced ? `Results filed at ${statusLabel} IST` : "Results not filed yet",
      event.note,
    ]
      .filter(Boolean)
      .join("\n"),
  );
  let ariaLabel = $derived(
    `${event.tradingSymbol}, ${event.company}, ${
      announced ? `announced at ${statusLabel} IST` : "scheduled"
    }`,
  );

  function numeric(value: unknown): number | undefined {
    return typeof value === "number" && Number.isFinite(value) ? value : undefined;
  }

  function toneOf(value: number | undefined): "is-positive" | "is-negative" | null {
    if (typeof value !== "number" || value === 0) return null;
    return value > 0 ? "is-positive" : "is-negative";
  }

  function formatPercent(value: number | undefined): string {
    if (value === undefined) return "—";
    return `${value > 0 ? "+" : ""}${value.toFixed(2)}%`;
  }

  function filedTime(value: string | null): string {
    if (!value) return "Scheduled";
    const timestamp = Date.parse(value);
    return Number.isFinite(timestamp) ? formatIstTime(timestamp) : "Announced";
  }

  function initial(value: string): string {
    return (Array.from(value.trim())[0] ?? "?").toUpperCase();
  }
</script>

<div
  class="atlas-watchlist__row-wrap atlas-earnings__row-wrap"
  class:is-selected={selected}
  bind:this={rowElement}
>
  <button
    class="atlas-watchlist__row atlas-earnings__row"
    class:is-selected={selected}
    type="button"
    data-event-key={earningsEventKey(event)}
    data-trading-symbol={event.tradingSymbol}
    aria-current={selected ? "true" : undefined}
    aria-label={ariaLabel}
    title={rowTitle}
    onclick={() => onSelect(event)}
    onkeydown={onNavigate}
  >
    <span class="atlas-watchlist__symbol-cell">
      {#if logo && !logoFailed}
        <img
          class="atlas-watchlist__logo"
          src={logo}
          alt=""
          loading="lazy"
          onerror={() => (logoFailed = true)}
        />
      {:else}
        <span class="atlas-watchlist__monogram" aria-hidden="true">
          {initial(event.tradingSymbol)}
        </span>
      {/if}
      <span class="atlas-watchlist__name atlas-earnings__ticker">{event.tradingSymbol}</span>
      <HalalStatusDot {halalStatus} />
    </span>

    <span
      class="atlas-watchlist__quote atlas-earnings__change"
      class:is-positive={tone === "is-positive"}
      class:is-negative={tone === "is-negative"}
    >
      {formatPercent(changePercent)}
    </span>

    <span class="atlas-earnings__status" class:is-announced={announced}>
      {#if announced}
        <svg viewBox="0 0 12 12" aria-hidden="true">
          <path
            d="M2.5 6.5 5 9l4.5-6"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linecap="round"
            stroke-linejoin="round"
          ></path>
        </svg>
      {/if}
      <span>{statusLabel}</span>
    </span>
  </button>
</div>
