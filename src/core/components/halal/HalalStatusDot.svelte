<script lang="ts">
  import { formatEarningsDate } from "@atlas/core/lib/earnings/calendar";
  import type { HalalStockResult } from "@atlas/core/lib/halal/types";

  interface Props {
    halalStatus: HalalStockResult | null;
    earningsDate?: string | null;
  }

  let { halalStatus, earningsDate = null }: Props = $props();

  let label = $derived(
    earningsDate ? `Earnings: ${formatEarningsDate(earningsDate)} ${earningsDate.slice(0, 4)}` : "",
  );
</script>

<span
  class="atlas-halal-dot"
  data-status={halalStatus?.status ?? "unverified"}
  title={label || undefined}
  aria-label={label || undefined}
  aria-hidden={label ? undefined : "true"}
></span>
