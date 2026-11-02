<script lang="ts">
  import { onMount } from "svelte";
  import { COLOR_NAMES, type ColorName } from "@atlas/core/lib/watchlist/watchlist";
  import ColorRibbon from "./ColorRibbon.svelte";
  import { COLOR_HEX } from "./colors";

  interface Props {
    symbol: string;
  }

  let { symbol }: Props = $props();

  let color = $state<ColorName | null>(null);
  let paletteOpen = $state(false);
  let busy = $state(false);
  let ribbon = $state<HTMLButtonElement>();
  let palette = $state<HTMLDivElement>();
  let paletteLeft = $state(0);
  let paletteTop = $state(0);

  let title = $derived(color ? `Remove ${color} color` : "Set symbol color");

  $effect(() => {
    const current = symbol;
    const watchlist = window.atlasWatchlist;
    let active = true;
    let generation = 0;
    color = null;
    paletteOpen = false;

    if (!watchlist) return;

    const refresh = () => {
      const currentGeneration = ++generation;
      void watchlist
        .getSymbolColor(current)
        .then((next) => {
          if (active && currentGeneration === generation) color = next;
        })
        .catch((error) => {
          console.warn("[atlas:watchlist] Could not read symbol color", error);
          if (active && currentGeneration === generation) color = null;
        });
    };

    refresh();
    const stops = [
      watchlist.onListChanged(refresh),
      watchlist.onListAdded(refresh),
      watchlist.onListRemoved(refresh),
      watchlist.onListRenamed(refresh),
    ];

    return () => {
      active = false;
      for (const stop of stops) stop();
    };
  });

  onMount(() => {
    const document = ribbon?.ownerDocument ?? window.document;

    const onPointerDown = (event: PointerEvent) => {
      if (!paletteOpen) return;

      const target = event.target as Node | null;
      if (ribbon?.contains(target) || palette?.contains(target)) return;
      paletteOpen = false;
    };

    const onKeydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") paletteOpen = false;
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeydown);

    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeydown);
    };
  });

  async function applyColor(next: ColorName): Promise<void> {
    const watchlist = window.atlasWatchlist;
    if (!watchlist || busy) return;

    busy = true;
    try {
      await watchlist.setSymbolColor(symbol, next);
      await watchlist.setLastColor(next);
      color = next;
      paletteOpen = false;
    } catch (error) {
      console.warn("[atlas:watchlist] Could not set symbol color", error);
    } finally {
      busy = false;
    }
  }

  async function onRibbonClick(event: MouseEvent): Promise<void> {
    event.preventDefault();
    event.stopPropagation();

    const watchlist = window.atlasWatchlist;
    if (!watchlist || busy) return;

    if (color) {
      busy = true;
      try {
        await watchlist.setSymbolColor(symbol, null);
        color = null;
      } catch (error) {
        console.warn("[atlas:watchlist] Could not clear symbol color", error);
      } finally {
        busy = false;
      }
      return;
    }

    try {
      const last = await watchlist.getLastColor();
      if (last) await applyColor(last);
      else openPalette();
    } catch (error) {
      console.warn("[atlas:watchlist] Could not read the last color", error);
      openPalette();
    }
  }

  function onRibbonContextMenu(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    openPalette();
  }

  function openPalette(): void {
    if (!ribbon) return;

    const rect = ribbon.getBoundingClientRect();
    paletteLeft = Math.max(4, Math.min(rect.right + 6, window.innerWidth - 180));
    paletteTop = Math.max(4, Math.min(rect.top - 4, window.innerHeight - 230));
    paletteOpen = true;
  }
</script>

<div class="atlas-symbol-color-ribbon" class:is-empty={!color}>
  <button
    class="atlas-symbol-color-ribbon__button"
    type="button"
    bind:this={ribbon}
    {title}
    aria-label={title}
    aria-haspopup="menu"
    aria-expanded={paletteOpen}
    onclick={onRibbonClick}
    oncontextmenu={onRibbonContextMenu}
  >
    <ColorRibbon {color} />
  </button>

  {#if paletteOpen}
    <div
      class="atlas-symbol-color-ribbon__palette"
      role="menu"
      aria-label="Symbol color"
      bind:this={palette}
      style:left={`${paletteLeft}px`}
      style:top={`${paletteTop}px`}
    >
      {#each COLOR_NAMES as name (name)}
        <button
          class="atlas-symbol-color-ribbon__choice"
          type="button"
          role="menuitem"
          onclick={() => void applyColor(name)}
        >
          <span class="atlas-symbol-color-ribbon__swatch" style:background={COLOR_HEX[name]}></span>
          <span>{name}</span>
        </button>
      {/each}
    </div>
  {/if}
</div>
