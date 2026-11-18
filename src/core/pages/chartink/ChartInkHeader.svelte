<script lang="ts">
  import { onMount, tick } from "svelte";
  import type { ExternalScan, ScanColumn } from "@atlas/core/lib/chartink/types";

  interface Props {
    scans: ExternalScan[];
    activeId: string | null;
    loading: boolean;
    updatedAt: number | null;
    columns: ScanColumn[];
    hiddenColumns: string[];
    showOnlyHalal: boolean;
    onToggleHalal: (value: boolean) => void;
    onSelectScan: (id: string) => void;
    onAddScan: () => void;
    onRefresh: () => void;
    onRename: () => void;
    onDelete: () => void;
    onToggleColumn: (key: string, visible: boolean) => void;
    onOpenGroups: () => void;
  }

  let {
    scans,
    activeId,
    loading,
    updatedAt,
    columns,
    hiddenColumns,
    showOnlyHalal,
    onToggleHalal,
    onSelectScan,
    onAddScan,
    onRefresh,
    onRename,
    onDelete,
    onToggleColumn,
    onOpenGroups,
  }: Props = $props();

  let header = $state<HTMLElement>();
  let trigger = $state<HTMLButtonElement>();
  let menu = $state<HTMLDivElement>();
  let overflowMenu = $state<HTMLDivElement>();
  let menuOpen = $state(false);
  let overflowOpen = $state(false);

  let activeScan = $derived(scans.find((scan) => scan.id === activeId));
  let updatedLabel = $derived(
    updatedAt
      ? new Date(updatedAt).toLocaleTimeString("en-IN", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          timeZone: "Asia/Kolkata",
        })
      : "Not loaded",
  );
  let refreshTitle = $derived(loading ? "Refreshing scan…" : `Refresh scan · ${updatedLabel}`);

  onMount(() => {
    const document = header?.ownerDocument;
    if (!document) return;

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (!header?.contains(target)) {
        menuOpen = false;
        overflowOpen = false;
      }
    };
    const onKeydown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (overflowOpen) {
        overflowOpen = false;
        header?.querySelector<HTMLButtonElement>(".atlas-chartink__overflow-button")?.focus();
      } else if (menuOpen) {
        menuOpen = false;
        trigger?.focus();
      }
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeydown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeydown);
    };
  });

  $effect(() => {
    if (!menuOpen) return;
    let cancelled = false;
    void tick().then(() => {
      if (cancelled || !menuOpen) return;
      menu?.querySelector<HTMLButtonElement>('[aria-current="true"]')?.focus();
    });
    return () => {
      cancelled = true;
    };
  });

  $effect(() => {
    if (!overflowOpen) return;
    let cancelled = false;
    void tick().then(() => {
      if (cancelled || !overflowOpen) return;
      overflowMenu?.querySelector<HTMLButtonElement>(".atlas-watchlist__overflow-item")?.focus();
    });
    return () => {
      cancelled = true;
    };
  });

  function selectScan(id: string): void {
    menuOpen = false;
    onSelectScan(id);
    trigger?.focus();
  }

  function toggleMenu(): void {
    overflowOpen = false;
    menuOpen = !menuOpen;
  }

  function toggleOverflow(): void {
    menuOpen = false;
    overflowOpen = !overflowOpen;
  }

  function closeOverflow(): void {
    overflowOpen = false;
  }
</script>

<header class="atlas-watchlist__header atlas-chartink__header" bind:this={header}>
  <div class="atlas-watchlist__switcher">
    <button
      class="atlas-watchlist__switcher-button"
      type="button"
      aria-haspopup="menu"
      aria-expanded={menuOpen}
      aria-controls="atlas-chartink-menu"
      bind:this={trigger}
      disabled={scans.length === 0}
      onclick={toggleMenu}
    >
      <span class="atlas-watchlist__switcher-title">
        {activeScan?.name ?? "ChartInk"}
      </span>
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
        id="atlas-chartink-menu"
        role="menu"
        aria-label="Saved ChartInk scans"
        bind:this={menu}
      >
        {#each scans as scan (scan.id)}
          <button
            class="atlas-watchlist__menu-item"
            class:is-active={scan.id === activeId}
            type="button"
            role="menuitem"
            aria-current={scan.id === activeId ? "true" : undefined}
            onclick={() => selectScan(scan.id)}
          >
            <span class="atlas-watchlist__menu-title">{scan.name}</span>
            {#if scan.id === activeId}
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
        <div class="atlas-watchlist__menu-divider"></div>
        <button
          class="atlas-watchlist__menu-item"
          type="button"
          role="menuitem"
          onclick={() => {
            menuOpen = false;
            onAddScan();
          }}
        >
          Add scan…
        </button>
      </div>
    {/if}
  </div>

  <div class="atlas-watchlist__header-actions">
    <button
      class="atlas-watchlist__header-action"
      type="button"
      aria-label="Add ChartInk scan"
      title="Add scan"
      onclick={onAddScan}
    >
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path
          d="M8 3v10M3 8h10"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
        ></path>
      </svg>
    </button>

    <button
      class="atlas-watchlist__header-action atlas-chartink__refresh"
      class:is-spinning={loading}
      type="button"
      aria-label="Refresh scan"
      title={refreshTitle}
      disabled={loading || !activeScan}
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
        class="atlas-watchlist__header-action atlas-watchlist__overflow-button atlas-chartink__overflow-button"
        type="button"
        aria-haspopup="menu"
        aria-expanded={overflowOpen}
        aria-controls="atlas-chartink-overflow"
        aria-label="ChartInk menu"
        title="ChartInk menu"
        onclick={toggleOverflow}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="5" cy="12" r="1.5" fill="currentColor"></circle>
          <circle cx="12" cy="12" r="1.5" fill="currentColor"></circle>
          <circle cx="19" cy="12" r="1.5" fill="currentColor"></circle>
        </svg>
      </button>

      {#if overflowOpen}
        <div
          class="atlas-watchlist__overflow-menu"
          id="atlas-chartink-overflow"
          role="menu"
          aria-label="ChartInk"
          bind:this={overflowMenu}
        >
          <button
            class="atlas-watchlist__menu-item atlas-watchlist__overflow-item"
            type="button"
            role="menuitem"
            onclick={() => {
              closeOverflow();
              onOpenGroups();
            }}
          >
            Shortcut groups…
          </button>
          {#if activeScan}
            <button
              class="atlas-watchlist__menu-item atlas-watchlist__overflow-item"
              type="button"
              role="menuitem"
              onclick={() => {
                closeOverflow();
                onRename();
              }}
            >
              Rename scan…
            </button>
            <button
              class="atlas-watchlist__menu-item atlas-watchlist__overflow-item is-danger"
              type="button"
              role="menuitem"
              onclick={() => {
                closeOverflow();
                onDelete();
              }}
            >
              Delete scan…
            </button>
          {/if}

          <div class="atlas-watchlist__menu-divider"></div>
          <button
            class="atlas-watchlist__menu-item atlas-watchlist__overflow-item"
            type="button"
            role="menuitemcheckbox"
            aria-checked={showOnlyHalal}
            onclick={() => onToggleHalal(!showOnlyHalal)}
          >
            <span>Show only halal</span>
            {#if showOnlyHalal}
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

          {#if columns.length}
            <div class="atlas-watchlist__menu-divider"></div>
            <span class="atlas-watchlist__menu-label">Show columns</span>
            {#each columns as column (column.key)}
              <button
                class="atlas-watchlist__menu-item atlas-watchlist__overflow-item"
                type="button"
                role="menuitemcheckbox"
                aria-checked={!hiddenColumns.includes(column.key)}
                onclick={() => onToggleColumn(column.key, hiddenColumns.includes(column.key))}
              >
                <span>{column.label}</span>
                {#if !hiddenColumns.includes(column.key)}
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
          {/if}

          <div class="atlas-watchlist__menu-divider"></div>
          <span class="atlas-watchlist__menu-label">Updated</span>
          <span class="atlas-chartink__menu-value">
            {loading ? "Refreshing…" : `${updatedLabel}${updatedAt ? " IST" : ""}`}
          </span>
        </div>
      {/if}
    </div>
  </div>
</header>
