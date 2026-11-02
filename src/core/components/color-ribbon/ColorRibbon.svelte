<script lang="ts">
  import type { ColorName } from "@atlas/core/lib/watchlist/watchlist";
  import { COLOR_HEX } from "./colors";

  interface Props {
    color: ColorName | null;
  }

  let { color }: Props = $props();
</script>

<svg class="atlas-color-ribbon" viewBox="0 0 10 16" aria-hidden="true">
  <path
    d="M0 0h10L6.5 8 10 16H0Z"
    fill={color ? COLOR_HEX[color] : "none"}
    stroke={color ? "none" : "currentColor"}
    stroke-width={color ? 0 : 1}
  ></path>
</svg>
