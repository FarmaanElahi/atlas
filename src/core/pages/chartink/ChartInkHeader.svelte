<script lang="ts">
  import { Button } from "@ui-sdk/svelte/button";
  import {
    Menu,
    MenuCheckboxItem,
    MenuContent,
    MenuGroup,
    MenuGroupLabel,
    MenuItem,
    MenuItemIndicator,
    MenuRadioGroup,
    MenuRadioItem,
    MenuSeparator,
    MenuTrigger,
  } from "@ui-sdk/svelte/menu";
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

  function onScanAction(value: string): void {
    if (value === "add") onAddScan();
    else onSelectScan(value);
  }

  function onOverflowAction(value: string): void {
    if (value === "groups") onOpenGroups();
    else if (value === "rename") onRename();
    else if (value === "delete") onDelete();
  }

  function onOverflowChecked(checked: boolean, value: string): void {
    if (value === "halal") onToggleHalal(checked);
    else onToggleColumn(value, checked);
  }
</script>

<header class="atlas-watchlist__header atlas-chartink__header">
  <div class="atlas-watchlist__switcher">
    <Menu onAction={onScanAction}>
      <MenuTrigger
        class="atlas-watchlist__switcher-button"
        aria-label="Saved ChartInk scans"
        disabled={scans.length === 0}
      >
        <span class="atlas-watchlist__switcher-title">
          {activeScan?.name ?? "ChartInk"}
        </span>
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
      </MenuTrigger>
      <MenuContent align="start">
        <MenuRadioGroup value={activeId ?? ""} onValueChange={(value) => onSelectScan(value)}>
          {#each scans as scan (scan.id)}
            <MenuRadioItem value={scan.id}>
              <MenuItemIndicator keepMounted>
                <svg viewBox="0 0 12 12" aria-hidden="true">
                  <path
                    d="M2.5 6.5 5 9l4.5-6"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.5"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  ></path>
                </svg>
              </MenuItemIndicator>
              {scan.name}
            </MenuRadioItem>
          {/each}
        </MenuRadioGroup>
        <MenuSeparator />
        <MenuItem value="add">Add scan…</MenuItem>
      </MenuContent>
    </Menu>
  </div>

  <div class="atlas-watchlist__header-actions">
    <Button aria-label="Add ChartInk scan" title="Add scan" onclick={onAddScan}>
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path
          d="M8 3v10M3 8h10"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
        ></path>
      </svg>
    </Button>

    <Button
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
    </Button>

    <Menu
      onAction={onOverflowAction}
      onCheckedChange={(checked, details) => onOverflowChecked(checked, String(details.value))}
    >
      <MenuTrigger
        class="atlas-watchlist__header-action atlas-watchlist__overflow-button atlas-chartink__overflow-button"
        aria-label="ChartInk menu"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="5" cy="12" r="1.5" fill="currentColor"></circle>
          <circle cx="12" cy="12" r="1.5" fill="currentColor"></circle>
          <circle cx="19" cy="12" r="1.5" fill="currentColor"></circle>
        </svg>
      </MenuTrigger>
      <MenuContent align="end">
        <MenuItem value="groups">Shortcut groups…</MenuItem>
        {#if activeScan}
          <MenuItem value="rename">Rename scan…</MenuItem>
          <MenuItem value="delete" destructive>Delete scan…</MenuItem>
        {/if}
        <MenuSeparator />
        <MenuCheckboxItem value="halal" checked={showOnlyHalal}>Show only halal</MenuCheckboxItem>
        {#if columns.length}
          <MenuSeparator />
          <MenuGroup>
            <MenuGroupLabel>Show columns</MenuGroupLabel>
            {#each columns as column (column.key)}
              <MenuCheckboxItem value={column.key} checked={!hiddenColumns.includes(column.key)}>
                <MenuItemIndicator keepMounted>
                  <svg viewBox="0 0 12 12" aria-hidden="true">
                    <path
                      d="M2.5 6.5 5 9l4.5-6"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.5"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    ></path>
                  </svg>
                </MenuItemIndicator>
                {column.label}
              </MenuCheckboxItem>
            {/each}
          </MenuGroup>
        {/if}
        <MenuSeparator />
        <MenuGroup>
          <MenuGroupLabel>Updated</MenuGroupLabel>
          <div role="presentation" class="atlas-chartink__menu-value">
            {loading ? "Refreshing…" : `${updatedLabel}${updatedAt ? " IST" : ""}`}
          </div>
        </MenuGroup>
      </MenuContent>
    </Menu>
  </div>
</header>
