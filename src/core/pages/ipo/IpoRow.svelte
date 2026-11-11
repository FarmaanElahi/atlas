<script lang="ts">
  import type { IpoRow as IpoRowData } from "@atlas/core/lib/ipo/types";

  interface Props {
    row: IpoRowData;
    onSelect: (row: IpoRowData) => void;
  }

  let { row, onSelect }: Props = $props();

  let age = $derived(row.ageDays === 0 ? "Today" : `${row.ageDays}d`);
  let last = $derived(formatPrice(row.last));
  let change = $derived(formatPercent(row.change));
  let sinceIpo = $derived(formatPercent(row.offerPerformance));
  let issue = $derived(formatIssue(row.issueAmount));
  let tone = $derived(
    row.change === null || row.change === 0 ? null : row.change > 0 ? "is-positive" : "is-negative",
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

<div class="atlas-watchlist__row-wrap atlas-ipo__row-wrap">
  <button
    class="atlas-watchlist__row atlas-ipo__row"
    type="button"
    title={`${row.company} · ${row.exchange} · Offer ${row.offerPrice === null ? "—" : `₹${row.offerPrice.toFixed(2)}`}`}
    onclick={() => onSelect(row)}
  >
    <span class="atlas-watchlist__symbol-cell">
      <span class="atlas-watchlist__monogram" aria-hidden="true">{initial(row.tradingSymbol)}</span>
      <span class="atlas-watchlist__name">{row.tradingSymbol}</span>
    </span>
    <span class="atlas-ipo__listed" title={`Listed ${row.listedAt}`}>{age}</span>
    <span class="atlas-watchlist__quote">{last}</span>
    <span
      class="atlas-watchlist__quote"
      class:is-positive={tone === "is-positive"}
      class:is-negative={tone === "is-negative"}
      title="Change today"
    >
      {change}
    </span>
    <span
      class="atlas-watchlist__quote"
      class:is-positive={sinceIpoTone === "is-positive"}
      class:is-negative={sinceIpoTone === "is-negative"}
      title="Change since IPO offer price"
    >
      {sinceIpo}
    </span>
    <span class="atlas-watchlist__quote atlas-ipo__issue" title="Issue size (₹ crore)">{issue}</span
    >
  </button>
</div>
