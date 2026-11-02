<script lang="ts">
  import SymbolColorRibbon from "@atlas/core/components/color-ribbon/SymbolColorRibbon.svelte";
  import type { WatchlistColumnVisibility } from "@atlas/core/lib/watchlist/watchlist";
  import type { QuoteData, QuoteValues, SymbolInfo } from "@atlas/types/chart";

  interface Props {
    symbol: string;
    activeSymbol: string | null;
    showLogos: boolean;
    columns: WatchlistColumnVisibility;
    canDelete: boolean;
    onDelete: (symbol: string) => void;
    onSelect: (symbol: string) => void;
    onNavigate: (event: KeyboardEvent) => void;
    onContextMenu: (event: MouseEvent) => void;
  }

  let {
    symbol,
    activeSymbol,
    showLogos,
    columns,
    canDelete,
    onDelete,
    onSelect,
    onNavigate,
    onContextMenu,
  }: Props = $props();

  let resolved = $state<SymbolInfo | null>(null);
  let quote = $state<QuoteData | null>(null);
  let logoFailed = $state(false);
  let requestedSymbol: string | null = null;
  let resolveGeneration = 0;

  $effect(() => {
    const current = symbol;
    const symbolsApi = window.atlasSymbols;
    if (!symbolsApi) return;

    // Parent list updates can re-run this effect with the same symbol. Keep the
    // resolved row stable instead of flashing the raw symbol again.
    if (requestedSymbol === current) return;

    requestedSymbol = current;
    const generation = ++resolveGeneration;
    resolved = null;
    logoFailed = false;

    void symbolsApi
      .resolve(current)
      .then((result) => {
        if (generation === resolveGeneration) resolved = result;
      })
      .catch(() => {
        if (generation === resolveGeneration) resolved = null;
      });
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
  let lastValue = $derived(numeric(quote?.v?.lp));
  let changeValue = $derived(numeric(quote?.v?.ch));
  let changePercentValue = $derived(numeric(quote?.v?.chp));
  let turnoverValue = $derived(turnoverNumber(quote?.v));
  let last = $derived(formatPrice(lastValue));
  let change = $derived(formatPrice(changeValue));
  let changePercent = $derived(formatPercent(changePercentValue));
  let turnover = $derived(formatTurnover(turnoverValue));
  let tone = $derived(toneOf(changePercentValue ?? changeValue));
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

  function numeric(value: unknown): number | undefined {
    return typeof value === "number" && Number.isFinite(value) ? value : undefined;
  }

  function positive(value: unknown): number | undefined {
    const number = numeric(value);
    return number !== undefined && number > 0 ? number : undefined;
  }

  function averagePrice(values: QuoteValues | undefined): number | undefined {
    const high = positive(values?.high_price) ?? positive(resolved?.high);
    const low = positive(values?.low_price) ?? positive(resolved?.low);
    const close = positive(values?.lp) ?? positive(resolved?.close);
    if (high === undefined || low === undefined || close === undefined) return undefined;
    return (high + low + close) / 3;
  }

  function turnoverNumber(values: QuoteValues | undefined): number | null {
    const average = averagePrice(values);
    const volume = numeric(values?.volume) ?? numeric(resolved?.vol);
    if (average === undefined || volume === undefined) return null;
    return (average * volume) / 10_000_000;
  }

  function formatTurnover(value: number | null): string {
    return value === null ? "—" : value.toFixed(1);
  }

  function toneOf(value: number | undefined): "is-positive" | "is-negative" | null {
    if (typeof value !== "number" || value === 0) return null;
    return value > 0 ? "is-positive" : "is-negative";
  }

  function initial(name: string): string {
    const first = Array.from(name.trim())[0] ?? "?";
    return first.toUpperCase();
  }

  function onKeydown(event: KeyboardEvent): void {
    if (event.key !== "Delete" || !canDelete) {
      onNavigate(event);
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    onDelete(symbol);
  }
</script>

<div class="atlas-watchlist__row-wrap" class:is-selected={selected}>
  <SymbolColorRibbon {symbol} />

  <button
    class="atlas-watchlist__row"
    class:is-selected={selected}
    type="button"
    data-symbol={symbol}
    data-sort-symbol={resolved?.name ?? resolved?.ticker ?? symbol}
    aria-current={selected ? "true" : undefined}
    title={resolved?.description || symbol}
    onclick={() => onSelect(symbol)}
    onkeydown={onKeydown}
    oncontextmenu={onContextMenu}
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
    {#if columns.last}
      <span
        class="atlas-watchlist__quote"
        class:is-positive={tone === "is-positive"}
        class:is-negative={tone === "is-negative"}
        data-column="last"
        data-sort-value={lastValue ?? ""}
      >
        {last}
      </span>
    {/if}
    {#if columns.change}
      <span
        class="atlas-watchlist__quote"
        class:is-positive={tone === "is-positive"}
        class:is-negative={tone === "is-negative"}
        data-column="change"
        data-sort-value={changeValue ?? ""}
      >
        {change}
      </span>
    {/if}
    {#if columns.changePercent}
      <span
        class="atlas-watchlist__quote"
        class:is-positive={tone === "is-positive"}
        class:is-negative={tone === "is-negative"}
        data-column="changePercent"
        data-sort-value={changePercentValue ?? ""}
      >
        {changePercent}
      </span>
    {/if}
    {#if columns.turnover}
      <span
        class="atlas-watchlist__quote"
        title="Turnover (₹ crore)"
        data-column="turnover"
        data-sort-value={turnoverValue ?? ""}
      >
        {turnover}
      </span>
    {/if}
  </button>

  {#if canDelete}
    <button
      class="atlas-watchlist__row-delete"
      type="button"
      tabindex="-1"
      title="Delete symbol"
      aria-label={`Delete ${resolved?.name ?? symbol}`}
      onclick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onDelete(symbol);
      }}
    >
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path
          d="M3.5 4.5h9M6 4.5V3h4v1.5M5 4.5l.5 8h5l.5-8M7 7v3.5M9 7v3.5"
          fill="none"
          stroke="currentColor"
          stroke-width="1.2"
          stroke-linecap="round"
          stroke-linejoin="round"
        ></path>
      </svg>
    </button>
  {/if}
</div>
