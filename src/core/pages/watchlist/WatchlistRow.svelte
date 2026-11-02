<script lang="ts">
  import type { Symbols } from "../../lib/symbols/symbols";

  interface Props {
    symbol: string;
    activeSymbol: string | null;
    onSelect: (symbol: string) => void;
    onNavigate: (event: KeyboardEvent) => void;
  }

  let { symbol, activeSymbol, onSelect, onNavigate }: Props = $props();

  let resolved = $state<Awaited<ReturnType<Symbols["resolve"]>> | null>(null);
  let logoFailed = $state(false);

  $effect(() => {
    const current = symbol;
    resolved = null;
    logoFailed = false;

    let cancelled = false;
    const symbolsApi = window.atlasSymbols;
    if (!symbolsApi) return;

    void symbolsApi.resolve(current).then((result) => {
      if (!cancelled) resolved = result;
    });

    return () => {
      cancelled = true;
    };
  });

  let selected = $derived(
    !!activeSymbol &&
      (symbol === activeSymbol ||
        symbol.trim() === activeSymbol.trim() ||
        resolved?.ticker === activeSymbol ||
        resolved?.ticker?.trim() === activeSymbol.trim()),
  );

  function initial(name: string): string {
    const first = Array.from(name.trim())[0] ?? "?";
    return first.toUpperCase();
  }
</script>

<button
  class="atlas-watchlist__row"
  class:is-selected={selected}
  type="button"
  data-symbol={symbol}
  aria-current={selected ? "true" : undefined}
  title={resolved?.description || symbol}
  onclick={() => onSelect(symbol)}
  onkeydown={onNavigate}
>
  {#if resolved?.logoUrl && !logoFailed}
    <img
      class="atlas-watchlist__logo"
      src={resolved.logoUrl}
      alt=""
      loading="lazy"
      onerror={() => (logoFailed = true)}
    />
  {:else}
    <span class="atlas-watchlist__monogram" aria-hidden="true">
      {initial(resolved?.name ?? symbol)}
    </span>
  {/if}
  <span class="atlas-watchlist__name">{resolved?.name ?? symbol}</span>
</button>
