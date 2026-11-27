<script lang="ts">
  import { Avatar, AvatarFallback, AvatarImage } from "@ui-sdk/svelte/avatar";
  import EarningsFlag from "@atlas/core/components/earnings/EarningsFlag.svelte";
  import OpenRangeBadge from "@atlas/core/components/market/OpenRangeBadge.svelte";
  import HalalStatusDot from "@atlas/core/components/halal/HalalStatusDot.svelte";
  import SymbolColorRibbon from "@atlas/core/components/color-ribbon/SymbolColorRibbon.svelte";
  import type { ScanColumn, ScanRow } from "@atlas/core/lib/chartink/types";
  import type { HalalStockResult } from "@atlas/core/lib/halal/types";
  import type { ResolvedPlatformSymbol } from "@atlas/core/lib/earnings/types";
  import { parsePrice } from "@atlas/core/lib/market/open-range";
  import { getQuoteStore } from "@atlas/core/lib/quotes/quote-store";

  interface Props {
    row: ScanRow;
    columns: ScanColumn[];
    selected: boolean;
    halalStatus: HalalStockResult | null;
    earningsDate: string | null;
    onSelect: (row: ScanRow) => void;
    onNavigate: (event: KeyboardEvent) => void;
  }

  let { row, columns, selected, halalStatus, earningsDate, onSelect, onNavigate }: Props = $props();

  let node = $state<HTMLButtonElement>();
  let resolved = $state<ResolvedPlatformSymbol | null>(null);
  let resolveAttempted = false;

  const quoteStore = getQuoteStore();

  let hostSymbol = $derived(resolved?.hostSymbol ?? null);
  let logo = $derived(resolved?.logoUrls[0] ?? null);
  let initial = $derived((Array.from(row.company.trim())[0] ?? "?").toUpperCase());
  let quote = $derived.by(() => {
    const ticker = hostSymbol;
    if (!ticker || !quoteStore) return null;
    const next = quoteStore.get(ticker);
    return next?.s === "ok" ? next : null;
  });
  let openValue = $derived(parsePrice(quote?.v?.open_price) ?? parsePrice(row.values.open));
  let highValue = $derived(parsePrice(quote?.v?.high_price) ?? parsePrice(row.values.high));
  let lowValue = $derived(parsePrice(quote?.v?.low_price) ?? parsePrice(row.values.low));

  $effect(() => {
    const platform = row.platform;
    const current = node;
    const platformSymbols = window.atlasPlatformSymbols;
    resolveAttempted = false;
    resolved = null;

    if (!platform || !current || !platformSymbols) return;

    let active = true;
    const resolve = () => {
      if (resolveAttempted) return;
      resolveAttempted = true;
      void platformSymbols
        .resolve(platform)
        .then((result) => {
          if (active) resolved = result;
        })
        .catch(() => {
          if (active) resolved = null;
        });
    };

    // Resolve only when the row is near the viewport. ChartInk scans can hold
    // hundreds of rows, and each uncached host lookup is a datafeed request.
    const Observer = current.ownerDocument.defaultView?.IntersectionObserver;
    if (!Observer) {
      resolve();
      return;
    }

    const observer = new Observer(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        resolve();
      },
      { rootMargin: "80px" },
    );
    observer.observe(current);

    return () => {
      active = false;
      observer.disconnect();
    };
  });

  // ChartInk scans can hold hundreds of rows, so only subscribe while a row is
  // near the viewport. The quote hub supplies live daily OHLC; hidden scan
  // columns do not matter.
  $effect(() => {
    const ticker = hostSymbol;
    const current = node;
    if (!ticker || !current || !quoteStore) return;

    let stop: (() => void) | null = null;
    const Observer = current.ownerDocument.defaultView?.IntersectionObserver;
    if (!Observer) {
      stop = quoteStore.acquire(ticker);
      return () => stop?.();
    }

    const observer = new Observer(
      (entries) => {
        const visible = entries.some((entry) => entry.isIntersecting);
        if (visible && !stop) stop = quoteStore.acquire(ticker);
        else if (!visible && stop) {
          stop();
          stop = null;
        }
      },
      { rootMargin: "80px" },
    );
    observer.observe(current);

    return () => {
      observer.disconnect();
      stop?.();
    };
  });

  function display(value: unknown, column: ScanColumn): string {
    if (value === null || value === undefined || value === "") return "—";

    if (column.kind === "percent") {
      const number = Number(value);
      return Number.isFinite(number) ? `${number.toFixed(2)}%` : String(value);
    }

    if (column.kind === "volume" || column.kind === "number") {
      const number = Number(value);
      if (!Number.isFinite(number)) return String(value);
      if (column.kind === "volume") {
        return number.toLocaleString("en-IN", {
          notation: "compact",
          maximumFractionDigits: 2,
        });
      }
      return number.toLocaleString("en-IN", { maximumFractionDigits: 2 });
    }

    return String(value);
  }

  function tone(value: unknown, column: ScanColumn): "is-positive" | "is-negative" | null {
    if (column.kind !== "percent") return null;
    const number = Number(value);
    if (!Number.isFinite(number) || number === 0) return null;
    return number > 0 ? "is-positive" : "is-negative";
  }
</script>

{#if hostSymbol}
  <SymbolColorRibbon symbol={hostSymbol} />
{:else}
  <span class="atlas-chartink__ribbon-placeholder" aria-hidden="true"></span>
{/if}

<button
  class="atlas-chartink__row"
  class:is-selected={selected}
  type="button"
  bind:this={node}
  data-row-key={row.key}
  data-symbol={row.tradingSymbol}
  aria-current={selected ? "true" : undefined}
  title={row.company}
  onclick={() => onSelect(row)}
  onkeydown={onNavigate}
>
  <span class="atlas-chartink__symbol-cell">
    <Avatar class="atlas-watchlist__avatar">
      {#if logo}<AvatarImage src={logo} alt="" loading="lazy" />{/if}
      <AvatarFallback aria-hidden="true">{initial}</AvatarFallback>
    </Avatar>
    <span class="atlas-watchlist__name atlas-chartink__ticker">{row.tradingSymbol}</span>
    <OpenRangeBadge open={openValue} high={highValue} low={lowValue} />
    <HalalStatusDot {halalStatus} {earningsDate} />
    <EarningsFlag {earningsDate} />
  </span>

  {#each columns as column (column.key)}
    <span
      class="atlas-chartink__value"
      class:is-positive={tone(row.values[column.key], column) === "is-positive"}
      class:is-negative={tone(row.values[column.key], column) === "is-negative"}
      data-column={column.key}
    >
      {display(row.values[column.key], column)}
    </span>
  {/each}
</button>
