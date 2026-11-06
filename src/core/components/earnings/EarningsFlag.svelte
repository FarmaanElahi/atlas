<script lang="ts">
  import { formatEarningsDate } from "@atlas/core/lib/earnings/calendar";

  interface Props {
    earningsDate: string | null;
  }

  let { earningsDate }: Props = $props();

  let active = $derived(!!earningsDate);
  let label = $derived(earningsDate ? `Earnings: ${formatEarningsDate(earningsDate)}` : "");
</script>

<span
  class="atlas-earnings-flag"
  class:is-active={active}
  title={active ? label : undefined}
  aria-label={active ? label : undefined}
  aria-hidden={active ? undefined : "true"}
>
  <svg viewBox="0 0 12 12" aria-hidden="true">
    <path
      d="M3 1.5v9M3.25 2h5.5L7.5 4.25l1.25 2.25h-5.5"
      fill="none"
      stroke="currentColor"
      stroke-width="1.25"
      stroke-linecap="round"
      stroke-linejoin="round"
    ></path>
  </svg>
</span>
