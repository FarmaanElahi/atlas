<script lang="ts">
  import { onMount } from "svelte";
  import { COLOR_NAMES, type ColorName } from "@atlas/core/lib/watchlist/watchlist";
  import ColorRibbon from "./ColorRibbon.svelte";
  import { COLOR_HEX } from "./colors";

  interface Props {
    symbol: string;
    color?: ColorName | null;
  }

  let { symbol, color }: Props = $props();

  let selfColor = $state<ColorName | null>(null);
  let optimisticColor = $state<ColorName | null | undefined>(undefined);
  let busy = $state(false);
  let paletteOpen = $state(false);
  let contextMenu = $state(false);
  let ribbon = $state<HTMLButtonElement>();
  let palette = $state<HTMLDivElement>();
  let paletteLeft = $state(0);
  let paletteTop = $state(0);

  let currentColor = $derived(
    optimisticColor !== undefined ? optimisticColor : color !== undefined ? color : selfColor,
  );
  let title = $derived(currentColor ? `Remove ${currentColor} color` : "Set symbol color");
  let shortName = $derived(symbol.split(":").at(-1)?.trim() || symbol);

  $effect(() => {
    optimisticColor = undefined;
    if (color !== undefined) return;

    const current = symbol;
    const watchlist = window.atlasWatchlist;
    let active = true;
    let generation = 0;
    selfColor = null;
    paletteOpen = false;
    contextMenu = false;

    if (!watchlist) return;

    const refresh = () => {
      const currentGeneration = ++generation;
      void watchlist
        .getSymbolColor(current)
        .then((next) => {
          if (active && currentGeneration === generation) selfColor = next;
        })
        .catch((error) => {
          console.warn("[atlas:watchlist] Could not read symbol color", error);
          if (active && currentGeneration === generation) selfColor = null;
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
      contextMenu = false;
    };

    const onKeydown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      paletteOpen = false;
      contextMenu = false;
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeydown);

    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeydown);
    };
  });

  async function applyColor(next: ColorName, keepPalette = false): Promise<void> {
    const watchlist = window.atlasWatchlist;
    if (!watchlist || busy) return;

    busy = true;
    try {
      await watchlist.setSymbolColor(symbol, next);
      await watchlist.setLastColor(next);
      optimisticColor = next;
      if (!keepPalette) {
        paletteOpen = false;
        contextMenu = false;
      }
    } catch (error) {
      console.warn("[atlas:watchlist] Could not set symbol color", error);
    } finally {
      busy = false;
    }
  }

  async function clearColor(keepPalette = false): Promise<void> {
    const watchlist = window.atlasWatchlist;
    if (!watchlist || busy) return;

    busy = true;
    try {
      await watchlist.setSymbolColor(symbol, null);
      optimisticColor = null;
      if (!keepPalette) {
        paletteOpen = false;
        contextMenu = false;
      }
    } catch (error) {
      console.warn("[atlas:watchlist] Could not clear symbol color", error);
    } finally {
      busy = false;
    }
  }

  async function onRibbonClick(event: MouseEvent): Promise<void> {
    event.preventDefault();
    event.stopPropagation();

    const watchlist = window.atlasWatchlist;
    if (!watchlist || busy) return;

    if (currentColor) {
      await clearColor();
      return;
    }

    try {
      const last = await watchlist.getLastColor();
      if (last) await applyColor(last);
      else openPalette(false);
    } catch (error) {
      console.warn("[atlas:watchlist] Could not read the last color", error);
      openPalette(false);
    }
  }

  function onRibbonContextMenu(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    openPalette(true);
  }

  function openPalette(explicit: boolean): void {
    if (!ribbon) return;

    contextMenu = explicit;
    const rect = ribbon.getBoundingClientRect();
    paletteLeft = Math.max(4, Math.min(rect.right + 8, window.innerWidth - 276));
    paletteTop = Math.max(4, Math.min(rect.top - 6, window.innerHeight - (explicit ? 104 : 60)));
    paletteOpen = true;
  }

  async function onChoice(name: ColorName): Promise<void> {
    if (currentColor === name) await clearColor(true);
    else await applyColor(name, true);
  }
</script>

<div class="atlas-symbol-color-ribbon" class:is-empty={!currentColor} class:is-open={paletteOpen}>
  <button
    class="atlas-symbol-color-ribbon__button"
    data-empty={currentColor ? undefined : ""}
    type="button"
    bind:this={ribbon}
    {title}
    aria-label={title}
    aria-haspopup="menu"
    aria-expanded={paletteOpen}
    onclick={onRibbonClick}
    oncontextmenu={onRibbonContextMenu}
  >
    <ColorRibbon color={currentColor} />
  </button>

  {#if paletteOpen}
    <div
      class="atlas-symbol-color-ribbon__palette"
      class:is-context={contextMenu}
      role="menu"
      aria-label="Symbol color"
      bind:this={palette}
      style:left={`${paletteLeft}px`}
      style:top={`${paletteTop}px`}
    >
      {#if contextMenu}
        <div class="atlas-symbol-color-ribbon__header">Flag/Unflag {shortName}</div>
      {/if}

      <div class="atlas-symbol-color-ribbon__swatches">
        {#each COLOR_NAMES as name (name)}
          <button
            class="atlas-symbol-color-ribbon__choice"
            class:is-selected={currentColor === name}
            type="button"
            role="menuitemradio"
            aria-checked={currentColor === name}
            aria-label={`${name} color`}
            title={name}
            onclick={() => void onChoice(name)}
          >
            <span class="atlas-symbol-color-ribbon__swatch" style:background={COLOR_HEX[name]}
            ></span>
          </button>
        {/each}
      </div>
    </div>
  {/if}
</div>
