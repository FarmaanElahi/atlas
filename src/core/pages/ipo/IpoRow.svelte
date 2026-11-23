<script lang="ts">
  import { getContext } from "svelte";
  import { Avatar, AvatarFallback } from "@ui-sdk/svelte/avatar";
  import { MenuContextTrigger } from "@ui-sdk/svelte/menu";
  import SymbolColorRibbon from "@atlas/core/components/color-ribbon/SymbolColorRibbon.svelte";
  import type { IpoColumnKey } from "@atlas/core/lib/ipo/columns";
  import type { IpoRow as IpoRowData } from "@atlas/core/lib/ipo/types";
  import { SYMBOL_MENU, type SymbolMenu } from "../watchlist/symbol-menu";

  interface Props {
    row: IpoRowData;
    columns: readonly IpoColumnKey[];
    selected: boolean;
    onSelect: (row: IpoRowData) => void;
    onNavigate: (event: KeyboardEvent) => void;
  }

  let { row, columns, selected, onSelect, onNavigate }: Props = $props();

  const symbolMenu = getContext<SymbolMenu>(SYMBOL_MENU);

  let node = $state<HTMLButtonElement>();
  let hostSymbol = $state<string | null>(null);
  let fallbackSymbol = $derived(`${row.exchange}:${row.tradingSymbol}`);
  let contextSymbol = $derived(hostSymbol ?? fallbackSymbol);

  $effect(() => {
    const platform = { exchange: row.exchange, tradingSymbol: row.tradingSymbol };
    const current = node;
    const platformSymbols = window.atlasPlatformSymbols;
    hostSymbol = null;
    if (!current || !platformSymbols) return;

    let active = true;
    const resolve = () => {
      void platformSymbols
        .resolve(platform)
        .then((resolved) => {
          if (active) hostSymbol = resolved?.hostSymbol ?? null;
        })
        .catch(() => {
          if (active) hostSymbol = null;
        });
    };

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

  let age = $derived(row.ageDays === 0 ? "Today" : `${row.ageDays}d`);
  let last = $derived(formatPrice(row.last));
  let change = $derived(formatPercent(row.change));
  let sinceListing = $derived(formatPercent(row.listingPerformance));
  let sinceIpo = $derived(formatPercent(row.offerPerformance));
  let issue = $derived(formatIssue(row.issueAmount));
  let tone = $derived(
    row.change === null || row.change === 0 ? null : row.change > 0 ? "is-positive" : "is-negative",
  );
  let sinceListingTone = $derived(
    row.listingPerformance === null || row.listingPerformance === 0
      ? null
      : row.listingPerformance > 0
        ? "is-positive"
        : "is-negative",
  );
  let sinceIpoTone = $derived(
    row.offerPerformance === null || row.offerPerformance === 0
      ? null
      : row.offerPerformance > 0
        ? "is-positive"
        : "is-negative",
  );

  function initial(value: string): string {
    return (Array.from(value.trim())[0] ?? "?").toUpperCase();
  }

  function formatPrice(value: number | null): string {
    if (value === null) return "—";
    return value.toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }

  function formatPercent(value: number | null): string {
    if (value === null) return "—";
    return `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`;
  }

  function formatIssue(value: number | null): string {
    if (value === null) return "—";
    return (value / 10_000_000).toLocaleString("en-IN", {
      maximumFractionDigits: 0,
    });
  }
</script>

<MenuContextTrigger controller={symbolMenu} payload={{ symbol: contextSymbol }}>
  <div class="atlas-watchlist__row-wrap atlas-ipo__row-wrap" class:is-selected={selected}>
    {#if hostSymbol}
      <SymbolColorRibbon symbol={hostSymbol} />
    {:else}
      <span class="atlas-ipo__ribbon-placeholder" aria-hidden="true"></span>
    {/if}
    <button
      class="atlas-watchlist__row atlas-ipo__row"
      class:is-selected={selected}
      type="button"
      data-row-key={row.key}
      aria-current={selected ? "true" : undefined}
      bind:this={node}
      title={`${row.company} · ${row.exchange} · Offer ${row.offerPrice === null ? "—" : `₹${row.offerPrice.toFixed(2)}`}`}
      onclick={() => onSelect(row)}
      onkeydown={onNavigate}
    >
      <span class="atlas-watchlist__symbol-cell">
        <Avatar class="atlas-watchlist__avatar">
          <AvatarFallback aria-hidden="true">{initial(row.tradingSymbol)}</AvatarFallback>
        </Avatar>
        <span class="atlas-watchlist__name">{row.tradingSymbol}</span>
      </span>
      {#if columns.includes("listed")}
        <span class="atlas-ipo__listed" title={`Listed ${row.listedAt}`}>{age}</span>
      {/if}
      {#if columns.includes("last")}
        <span class="atlas-watchlist__quote">{last}</span>
      {/if}
      {#if columns.includes("change")}
        <span
          class="atlas-watchlist__quote"
          class:is-positive={tone === "is-positive"}
          class:is-negative={tone === "is-negative"}
          title="Change today"
        >
          {change}
        </span>
      {/if}
      {#if columns.includes("sinceListing")}
        <span
          class="atlas-watchlist__quote"
          class:is-positive={sinceListingTone === "is-positive"}
          class:is-negative={sinceListingTone === "is-negative"}
          title={row.listingPrice === null
            ? "Change since first bar"
            : `Change since first bar · Listed at ₹${row.listingPrice.toFixed(2)}`}
        >
          {sinceListing}
        </span>
      {/if}
      {#if columns.includes("sinceIpo")}
        <span
          class="atlas-watchlist__quote"
          class:is-positive={sinceIpoTone === "is-positive"}
          class:is-negative={sinceIpoTone === "is-negative"}
          title="Change since IPO offer price"
        >
          {sinceIpo}
        </span>
      {/if}
      {#if columns.includes("issue")}
        <span class="atlas-watchlist__quote atlas-ipo__issue" title="Issue size (₹ crore)"
          >{issue}</span
        >
      {/if}
    </button>
  </div>
</MenuContextTrigger>
