<script lang="ts">
  import { openRangeLabel } from "@atlas/core/lib/market/open-range";

  interface Props {
    open?: number;
    high?: number;
    low?: number;
  }

  let { open, high, low }: Props = $props();

  let label = $derived(openRangeLabel(open, high, low));
  let description = $derived(
    label === "O=H"
      ? "Open equals high"
      : label === "O=L"
        ? "Open equals low"
        : label === "O=H=L"
          ? "Open equals high and low"
          : undefined,
  );
</script>

{#if label}
  <span class="atlas-open-range" title={description} aria-label={description}>{label}</span>
{/if}
