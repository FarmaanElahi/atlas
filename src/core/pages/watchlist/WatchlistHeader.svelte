<script lang="ts">
  import { tick } from "svelte";
  import type { WatchList } from "../../lib/watchlist/watchlist";

  interface Props {
    title: string;
    lists: Awaited<ReturnType<WatchList["getAllLists"]>>;
    activeId: string | null;
    menuOpen: boolean;
    disabled: boolean;
    onToggle: () => void;
    onSelect: (id: string) => void;
    onClose: (restoreFocus?: boolean) => void;
  }

  let { title, lists, activeId, menuOpen, disabled, onToggle, onSelect, onClose }: Props = $props();

  let trigger: HTMLButtonElement;
  let menu = $state<HTMLDivElement>();

  $effect(() => {
    if (!menuOpen) return;

    let cancelled = false;
    void tick().then(() => {
      if (cancelled || !menuOpen) return;
      const active = menu?.querySelector<HTMLButtonElement>('[aria-current="true"]');
      const first = menu?.querySelector<HTMLButtonElement>(".atlas-watchlist__menu-item");
      (active ?? first)?.focus();
    });

    return () => {
      cancelled = true;
    };
  });

  function onMenuKeydown(event: KeyboardEvent): void {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onClose(true);
      return;
    }

    if (event.key === "Tab") {
      onClose(true);
      return;
    }

    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;

    const items = [
      ...(menu?.querySelectorAll<HTMLButtonElement>(".atlas-watchlist__menu-item") ?? []),
    ];
    if (!items.length) return;

    const document = (event.currentTarget as HTMLElement).ownerDocument;
    const current = items.indexOf(document.activeElement as HTMLButtonElement);
    let next = current;

    if (event.key === "ArrowDown") next = current < 0 ? 0 : Math.min(current + 1, items.length - 1);
    else if (event.key === "ArrowUp") next = current <= 0 ? 0 : current - 1;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = items.length - 1;

    event.preventDefault();
    event.stopPropagation();
    items[next]?.focus();
  }

  function selectList(id: string): void {
    onSelect(id);
    trigger?.focus();
  }
</script>

<header class="atlas-watchlist__header">
  <div class="atlas-watchlist__switcher">
    <button
      class="atlas-watchlist__switcher-button"
      type="button"
      aria-haspopup="menu"
      aria-expanded={menuOpen}
      aria-controls="atlas-watchlist-menu"
      bind:this={trigger}
      {disabled}
      onclick={onToggle}
    >
      <span class="atlas-watchlist__switcher-title">{title}</span>
      <svg
        class="atlas-watchlist__chevron"
        class:is-open={menuOpen}
        viewBox="0 0 12 12"
        aria-hidden="true"
      >
        <path
          d="M3 4.5 6 7.5 9 4.5"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        ></path>
      </svg>
    </button>

    {#if menuOpen}
      <div
        class="atlas-watchlist__menu"
        id="atlas-watchlist-menu"
        role="menu"
        aria-label="Watchlists"
        tabindex="-1"
        bind:this={menu}
        onkeydown={onMenuKeydown}
      >
        {#each Object.values(lists) as list (list.id)}
          <button
            class="atlas-watchlist__menu-item"
            class:is-active={list.id === activeId}
            type="button"
            role="menuitem"
            aria-current={list.id === activeId ? "true" : undefined}
            onclick={() => selectList(list.id)}
          >
            <span class="atlas-watchlist__menu-title">{list.title}</span>
            {#if list.id === activeId}
              <svg class="atlas-watchlist__check" viewBox="0 0 12 12" aria-hidden="true">
                <path
                  d="M2.5 6.5 5 9l4.5-6"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                ></path>
              </svg>
            {/if}
          </button>
        {/each}
      </div>
    {/if}
  </div>
</header>
