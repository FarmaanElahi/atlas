<script lang="ts">
  import type { ColorName } from "@atlas/core/lib/watchlist/watchlist";
  import { COLOR_HEX } from "./colors";

  interface Props {
    color: ColorName | null;
  }

  let { color }: Props = $props();
  let colorValue = $derived(color ? COLOR_HEX[color] : undefined);
</script>

<svg
  class="atlas-color-ribbon"
  viewBox="0 0 14 12"
  width="14"
  height="12"
  fill="currentColor"
  focusable="false"
  preserveAspectRatio="none"
  aria-hidden="true"
  style:color={colorValue}
>
  <path d="M14 12l-4-6 4-6H0v12z"></path>
</svg>
