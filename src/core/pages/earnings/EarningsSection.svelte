<script lang="ts">
  interface Props {
    dateKey: string;
    title: string;
    count: number;
    collapsed: boolean;
    onToggle: (dateKey: string) => void;
  }

  let { dateKey, title, count, collapsed, onToggle }: Props = $props();
</script>

<div class="atlas-watchlist__section-wrap atlas-earnings__section-wrap">
  <button
    class="atlas-watchlist__section atlas-earnings__section"
    class:is-collapsed={collapsed}
    type="button"
    aria-expanded={!collapsed}
    aria-controls="atlas-earnings-rows"
    onclick={() => onToggle(dateKey)}
  >
    <svg class="atlas-watchlist__chevron" viewBox="0 0 12 12" aria-hidden="true">
      <path
        d="M3 4.5 6 7.5 9 4.5"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linecap="round"
        stroke-linejoin="round"
      ></path>
    </svg>
    <span class="atlas-earnings__section-title">{title}</span>
    <span class="atlas-earnings__section-count">{count}</span>
  </button>
</div>
