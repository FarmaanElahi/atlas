<script lang="ts">
  import type { HalalStockResult } from "@atlas/core/lib/halal/types";

  interface Props {
    halalStatus: HalalStockResult | null;
  }

  let { halalStatus }: Props = $props();

  let label = $derived.by(() => {
    if (!halalStatus) return "Unverified";
    const agency = halalStatus.agency ?? "Zamzam Capital";
    if (halalStatus.status === "halal") return `Halal · ${agency}`;
    if (halalStatus.status === "non-halal") return `Non-halal · ${agency}`;
    return halalStatus.reason ?? "Unverified";
  });
</script>

<span
  class="atlas-halal-dot"
  data-status={halalStatus?.status ?? "unverified"}
  title={label}
  aria-label={label}
></span>
