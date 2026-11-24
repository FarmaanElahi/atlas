<script lang="ts">
  import {
    Menu,
    MenuContent,
    MenuGroup,
    MenuGroupLabel,
    MenuItem,
    MenuRadioGroup,
    MenuItemIndicator,
    MenuRadioItem,
    MenuSeparator,
    MenuTrigger,
  } from "@ui-sdk/svelte/menu";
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
  let open = $state(false);

  let currentColor = $derived(
    optimisticColor !== undefined ? optimisticColor : color !== undefined ? color : selfColor,
  );
  let title = $derived(currentColor ? `Flag: ${currentColor}` : "Set symbol color");
  let shortName = $derived(symbol.split(":").at(-1)?.trim() || symbol);

  $effect(() => {
    optimisticColor = undefined;
    if (color !== undefined) return;

    const current = symbol;
    const watchlist = window.atlasWatchlist;
    let active = true;
    let generation = 0;
    selfColor = null;
    open = false;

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

  async function applyColor(next: ColorName | null): Promise<void> {
    const watchlist = window.atlasWatchlist;
    if (!watchlist || busy) return;

    busy = true;
    try {
      await watchlist.setSymbolColor(symbol, next);
      if (next) await watchlist.setLastColor(next);
      optimisticColor = next;
    } catch (error) {
      console.warn("[atlas:watchlist] Could not set symbol color", error);
    } finally {
      busy = false;
    }
  }

  function onAction(value: string): void {
    if (value === "clear") void applyColor(null);
  }
</script>

<Menu
  bind:open
  {onAction}
  onCheckedChange={(checked) => {
    if (!checked) void applyColor(null);
  }}
>
  <MenuTrigger
    class="atlas-symbol-color-ribbon__button"
    data-empty={currentColor ? undefined : ""}
    aria-label={title}
    {title}
    disabled={busy}
  >
    <ColorRibbon color={currentColor} />
  </MenuTrigger>
  <MenuContent side="bottom" align="start">
    <MenuGroup>
      <MenuGroupLabel>Flag {shortName}</MenuGroupLabel>
      <MenuRadioGroup
        value={currentColor ?? ""}
        onValueChange={(value) => void applyColor(value as ColorName)}
      >
        {#each COLOR_NAMES as name (name)}
          <MenuRadioItem value={name}>
            <MenuItemIndicator keepMounted>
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
            </MenuItemIndicator>
            <span
              class="atlas-symbol-color-ribbon__swatch"
              style:background={COLOR_HEX[name]}
              aria-hidden="true"
            ></span>
            {name}
          </MenuRadioItem>
        {/each}
      </MenuRadioGroup>
      <MenuSeparator />
      <MenuItem value="clear" disabled={!currentColor || busy} destructive>Clear flag</MenuItem>
    </MenuGroup>
  </MenuContent>
</Menu>
