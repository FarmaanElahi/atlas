<script lang="ts">
  import { Button } from "@ui-sdk/svelte/button";
  import {
    Menu,
    MenuContent,
    MenuGroup,
    MenuGroupLabel,
    MenuItem,
    MenuSeparator,
    MenuTrigger,
  } from "@ui-sdk/svelte/menu";
  import { formatIstTime } from "@atlas/core/lib/earnings/calendar";

  interface Props {
    loading: boolean;
    fetchedAt: number | null;
    onRefresh: () => void;
    onExpandAll: () => void;
    onCollapseAll: () => void;
  }

  let { loading, fetchedAt, onRefresh, onExpandAll, onCollapseAll }: Props = $props();

  let updatedLabel = $derived(fetchedAt ? `${formatIstTime(fetchedAt)} IST` : "Not loaded");
  let refreshTitle = $derived(
    loading
      ? "Refreshing earnings…"
      : fetchedAt
        ? `Refresh earnings · updated ${updatedLabel}`
        : "Refresh earnings",
  );
</script>

<header class="atlas-watchlist__header atlas-earnings__header">
  <span class="atlas-earnings__title">Earnings</span>

  <div class="atlas-watchlist__header-actions">
    <Button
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
    </Button>

    <Menu
      onAction={(value) => {
        if (value === "expand") onExpandAll();
        else if (value === "collapse") onCollapseAll();
      }}
    >
      <MenuTrigger
        class="atlas-watchlist__header-action atlas-watchlist__overflow-button"
        aria-label="Earnings calendar menu"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="5" cy="12" r="1.5" fill="currentColor"></circle>
          <circle cx="12" cy="12" r="1.5" fill="currentColor"></circle>
          <circle cx="19" cy="12" r="1.5" fill="currentColor"></circle>
        </svg>
      </MenuTrigger>
      <MenuContent align="end">
        <MenuItem value="expand">Expand all</MenuItem>
        <MenuItem value="collapse">Collapse all</MenuItem>
        <MenuSeparator />
        <MenuGroup>
          <MenuGroupLabel>Source</MenuGroupLabel>
          <div role="presentation" class="atlas-earnings__menu-value">NSE filings</div>
        </MenuGroup>
        <MenuGroup>
          <MenuGroupLabel>Updated</MenuGroupLabel>
          <div role="presentation" class="atlas-earnings__menu-value">
            {loading ? "Refreshing…" : updatedLabel}
          </div>
        </MenuGroup>
      </MenuContent>
    </Menu>
  </div>
</header>
