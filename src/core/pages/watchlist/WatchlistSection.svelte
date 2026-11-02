<script lang="ts">
  interface Props {
    title: string;
    collapsed: boolean;
    onToggle: (title: string) => void;
  }

  let { title, collapsed, onToggle }: Props = $props();
</script>

<button
  class="atlas-watchlist__section"
  class:is-collapsed={collapsed}
  type="button"
  aria-expanded={!collapsed}
  onclick={() => onToggle(title)}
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
  <span>{title}</span>
</button>
