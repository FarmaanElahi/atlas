<script lang="ts">
  import SymbolColorRibbon from "@atlas/core/components/color-ribbon/SymbolColorRibbon.svelte";
  import type { QuoteData, SymbolInfo } from "@atlas/types/chart";

  interface Props {
    symbol: string;
    activeSymbol: string | null;
    showLogos: boolean;
    showQuotes: boolean;
    onSelect: (symbol: string) => void;
    onNavigate: (event: KeyboardEvent) => void;
  }

  let { symbol, activeSymbol, showLogos, showQuotes, onSelect, onNavigate }: Props = $props();

  let resolved = $state<SymbolInfo | null>(null);
  let quote = $state<QuoteData | null>(null);
  let logoFailed = $state(false);

  $effect(() => {
    const current = symbol;
    resolved = null;
    logoFailed = false;

    let cancelled = false;
    const symbolsApi = window.atlasSymbols;
    if (!symbolsApi) return;

    void symbolsApi
      .resolve(current)
      .then((result) => {
        if (!cancelled) resolved = result;
      })
      .catch(() => {
        if (!cancelled) resolved = null;
      });

    return () => {
      cancelled = true;
    };
  });

  $effect(() => {
    const ticker = resolved?.ticker ?? resolved?.name;
    quote = null;
    if (!ticker) return;

    const quotesApi = window.atlasQuotes;
    if (!quotesApi) return;

    return quotesApi.subscribe(ticker, (next) => {
      quote = next.s === "ok" ? next : null;
    });
  });

  let logo = $derived(logoUrl(resolved));
  let last = $derived(formatPrice(quote?.v?.lp));
  let change = $derived(formatPrice(quote?.v?.ch));
  let changePercent = $derived(formatPercent(quote?.v?.chp));
  let tone = $derived(toneOf(quote?.v?.chp ?? quote?.v?.ch));
  let selected = $derived(
    !!activeSymbol &&
      (symbol === activeSymbol ||
        symbol.trim() === activeSymbol.trim() ||
        resolved?.ticker === activeSymbol ||
        resolved?.ticker?.trim() === activeSymbol.trim() ||
        resolved?.name === activeSymbol ||
        resolved?.name.trim() === activeSymbol.trim()),
  );

  function logoUrl(info: SymbolInfo | null): string | null {
    return info?.logo_urls?.[0] ?? null;
  }

  function formatPrice(value: number | undefined): string {
    if (typeof value !== "number") return "—";
    return value.toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }

  function formatPercent(value: number | undefined): string {
    if (typeof value !== "number") return "—";
    return `${value.toFixed(2)}%`;
  }

  function toneOf(value: number | undefined): "is-positive" | "is-negative" | null {
    if (typeof value !== "number" || value === 0) return null;
    return value > 0 ? "is-positive" : "is-negative";
  }

  function initial(name: string): string {
    const first = Array.from(name.trim())[0] ?? "?";
    return first.toUpperCase();
  }
</script>

<div class="atlas-watchlist__row-wrap">
  <SymbolColorRibbon {symbol} />

  <button
    class="atlas-watchlist__row"
    class:is-selected={selected}
    class:is-no-quotes={!showQuotes}
    type="button"
    data-symbol={symbol}
    aria-current={selected ? "true" : undefined}
    title={resolved?.description || symbol}
    onclick={() => onSelect(symbol)}
    onkeydown={onNavigate}
  >
    <span class="atlas-watchlist__symbol-cell">
      {#if showLogos}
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
            {initial(resolved?.name ?? symbol)}
          </span>
        {/if}
      {/if}
      <span class="atlas-watchlist__name">{resolved?.name ?? symbol}</span>
    </span>
    <span
      class="atlas-watchlist__quote"
      class:is-positive={tone === "is-positive"}
      class:is-negative={tone === "is-negative"}
    >
      {last}
    </span>
    <span
      class="atlas-watchlist__quote"
      class:is-positive={tone === "is-positive"}
      class:is-negative={tone === "is-negative"}
    >
      {change}
    </span>
    <span
      class="atlas-watchlist__quote"
      class:is-positive={tone === "is-positive"}
      class:is-negative={tone === "is-negative"}
    >
      {changePercent}
    </span>
  </button>
</div>
