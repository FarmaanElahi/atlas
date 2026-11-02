<script lang="ts">
  import { tick } from "svelte";
  import { formatIstTime } from "@atlas/core/lib/earnings/calendar";

  interface Props {
    loading: boolean;
    fetchedAt: number | null;
    menuOpen: boolean;
    onToggleMenu: () => void;
    onRefresh: () => void;
    onExpandAll: () => void;
    onCollapseAll: () => void;
    onCloseMenu: (restoreFocus?: boolean) => void;
  }

  let {
    loading,
    fetchedAt,
    menuOpen,
    onToggleMenu,
    onRefresh,
    onExpandAll,
    onCollapseAll,
    onCloseMenu,
  }: Props = $props();

  let trigger: HTMLButtonElement;
  let menu = $state<HTMLDivElement>();

  let updatedLabel = $derived(fetchedAt ? `${formatIstTime(fetchedAt)} IST` : "Not loaded");
  let refreshTitle = $derived(
    loading
      ? "Refreshing earnings…"
      : fetchedAt
        ? `Refresh earnings · updated ${updatedLabel}`
        : "Refresh earnings",
  );

  $effect(() => {
    if (!menuOpen) return;

    let cancelled = false;
    void tick().then(() => {
      if (cancelled || !menuOpen) return;
      menu?.querySelector<HTMLButtonElement>(".atlas-watchlist__overflow-item")?.focus();
    });

    return () => {
      cancelled = true;
    };
  });

  function onMenuKeydown(event: KeyboardEvent): void {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onCloseMenu(true);
      return;
    }

    if (event.key === "Tab") {
      onCloseMenu(true);
      return;
    }

    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;

    const items = [
      ...(menu?.querySelectorAll<HTMLButtonElement>(".atlas-watchlist__overflow-item") ?? []),
    ];
    if (!items.length) return;

    const current = items.indexOf(menu?.ownerDocument.activeElement as HTMLButtonElement);
    let next = current;

    if (event.key === "ArrowDown") next = current < 0 ? 0 : Math.min(current + 1, items.length - 1);
    else if (event.key === "ArrowUp") next = current <= 0 ? 0 : current - 1;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = items.length - 1;

    event.preventDefault();
    event.stopPropagation();
    items[next]?.focus();
  }
</script>

<header class="atlas-watchlist__header atlas-earnings__header">
  <span class="atlas-earnings__title">Earnings</span>

  <div class="atlas-watchlist__header-actions">
    <button
      class="atlas-watchlist__header-action atlas-earnings__refresh"
      class:is-spinning={loading}
      type="button"
      aria-label="Refresh earnings"
      title={refreshTitle}
      disabled={loading}
      onclick={onRefresh}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M20 11a8 8 0 1 1-2.34-5.66L20 8"
          fill="none"
          stroke="currentColor"
          stroke-width="1.7"
          stroke-linecap="round"
          stroke-linejoin="round"
        ></path>
        <path
          d="M20 3v5h-5"
          fill="none"
          stroke="currentColor"
          stroke-width="1.7"
          stroke-linecap="round"
          stroke-linejoin="round"
        ></path>
      </svg>
    </button>

    <div class="atlas-watchlist__overflow">
      <button
        class="atlas-watchlist__header-action atlas-watchlist__overflow-button"
        type="button"
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        aria-controls="atlas-earnings-menu"
        aria-label="Earnings calendar menu"
        title="Earnings calendar menu"
        bind:this={trigger}
        onclick={onToggleMenu}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="5" cy="12" r="1.5" fill="currentColor"></circle>
          <circle cx="12" cy="12" r="1.5" fill="currentColor"></circle>
          <circle cx="19" cy="12" r="1.5" fill="currentColor"></circle>
        </svg>
      </button>

      {#if menuOpen}
        <div
          class="atlas-watchlist__overflow-menu"
          id="atlas-earnings-menu"
          role="menu"
          aria-label="Earnings calendar"
          tabindex="-1"
          bind:this={menu}
          onkeydown={onMenuKeydown}
        >
          <button
            class="atlas-watchlist__menu-item atlas-watchlist__overflow-item"
            type="button"
            role="menuitem"
            onclick={() => {
              onExpandAll();
              onCloseMenu(true);
              trigger?.focus();
            }}
          >
            Expand all
          </button>
          <button
            class="atlas-watchlist__menu-item atlas-watchlist__overflow-item"
            type="button"
            role="menuitem"
            onclick={() => {
              onCollapseAll();
              onCloseMenu(true);
              trigger?.focus();
            }}
          >
            Collapse all
          </button>
          <div class="atlas-watchlist__menu-divider"></div>
          <span class="atlas-watchlist__menu-label">Source</span>
          <span class="atlas-earnings__menu-value">NSE filings</span>
          <span class="atlas-watchlist__menu-label">Updated</span>
          <span class="atlas-earnings__menu-value">
            {loading ? "Refreshing…" : updatedLabel}
          </span>
        </div>
      {/if}
    </div>
  </div>
</header>
