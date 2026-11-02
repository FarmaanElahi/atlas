<script lang="ts">
  import type { ResolvedSymbol } from "../../../../types/symbols";

  interface Props {
    symbol: string;
    resolved: ResolvedSymbol | null;
    selected: boolean;
    logoFailed: boolean;
    onSelect: (symbol: string) => void;
    onLogoError: (symbol: string) => void;
  }

  let { symbol, resolved, selected, logoFailed, onSelect, onLogoError }: Props = $props();

  function initial(name: string): string {
    const first = Array.from(name.trim())[0] ?? "?";
    return first.toUpperCase();
  }
</script>

<button
  class="atlas-watchlist__row"
  class:is-selected={selected}
  type="button"
  title={resolved?.description || symbol}
  onclick={() => onSelect(symbol)}
>
  {#if resolved?.logoUrl && !logoFailed}
    <img
      class="atlas-watchlist__logo"
      src={resolved.logoUrl}
      alt=""
      loading="lazy"
      onerror={() => onLogoError(symbol)}
    />
  {:else}
    <span class="atlas-watchlist__monogram" aria-hidden="true">
      {initial(resolved?.name ?? symbol)}
    </span>
  {/if}
  <span class="atlas-watchlist__name">{resolved?.name ?? symbol}</span>
</button>
