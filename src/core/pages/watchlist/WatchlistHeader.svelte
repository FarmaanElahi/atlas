<script lang="ts">
  import { Button } from "@ui-sdk/svelte/button";
  import ColorRibbon from "@atlas/core/components/color-ribbon/ColorRibbon.svelte";
  import {
    Menu,
    MenuCheckboxItem,
    MenuContent,
    MenuGroup,
    MenuGroupLabel,
    MenuItem,
    MenuItemIndicator,
    MenuSeparator,
    MenuTrigger,
  } from "@ui-sdk/svelte/menu";
  import type {
    ListSummary,
    WatchList,
    WatchlistColumnKey,
    WatchlistColumnVisibility,
  } from "@atlas/core/lib/watchlist/watchlist";

  interface Props {
    title: string;
    lists: Awaited<ReturnType<WatchList["getAllLists"]>>;
    activeId: string | null;
    favorites: string[];
    overflowOpen: boolean;
    columns: WatchlistColumnVisibility;
    disabled: boolean;
    addSymbolDisabled: boolean;
    onToggleOverflow: () => void;
    onToggleColumn: (column: WatchlistColumnKey) => void;
    onSelect: (id: string) => void;
    onRefreshLists: () => void;
    onToggleFavorite: (id: string) => void;
    onAddSymbol: () => void;
    onAddList: () => void;
    onAddCombo: () => void;
    onAddSection: () => void;
    onRenameList: () => void;
    onDeleteList: () => void;
    onEditCombo: () => void;
    onDeleteCombo: () => void;
  }

  let {
    title,
    lists,
    activeId,
    favorites,
    overflowOpen,
    columns,
    disabled,
    addSymbolDisabled,
    onToggleOverflow,
    onToggleColumn,
    onSelect,
    onRefreshLists,
    onToggleFavorite,
    onAddSymbol,
    onAddList,
    onAddCombo,
    onAddSection,
    onRenameList,
    onDeleteList,
    onEditCombo,
    onDeleteCombo,
  }: Props = $props();

  const columnOptions = [
    { key: "last", label: "Last" },
    { key: "change", label: "Change" },
    { key: "changePercent", label: "Change %" },
    { key: "turnover", label: "Turnover" },
  ] as const;

  let activeList = $derived(activeId ? lists[activeId] : undefined);
  let activeColor = $derived(activeList?.color ?? null);
  let activeLabel = $derived(activeList ? listLabel(activeList) : title);
  let switcherOpen = $state(false);

  // A list named "red" gets the capitalised label "Red"; a custom title keeps
  // its own casing even if the list has a color.
  function listLabel(list: ListSummary): string {
    if (list.color && list.title.trim().toLowerCase() === list.color.toLowerCase()) {
      return list.color;
    }
    return list.title;
  }
  let favoriteLists = $derived(
    favorites.map((id) => lists[id]).filter((list): list is ListSummary => !!list),
  );
  let otherLists = $derived(Object.values(lists).filter((list) => !favorites.includes(list.id)));

  function onSwitcherAction(value: string): void {
    switcherOpen = false;

    if (value === "add-list") onAddList();
    else if (value === "add-combo") onAddCombo();
    else if (value === "add-section") onAddSection();
    else if (value === "rename") {
      if (activeList?.kind === "combo") onEditCombo();
      else onRenameList();
    } else if (value === "delete") {
      if (activeList?.kind === "combo") onDeleteCombo();
      else onDeleteList();
    }
  }

  function onOverflowAction(value: string): void {
    const actions: Record<string, () => void> = {
      "add-list": onAddList,
      "add-combo": onAddCombo,
      "add-section": onAddSection,
      rename: onRenameList,
      delete: onDeleteList,
      "edit-combo": onEditCombo,
      "delete-combo": onDeleteCombo,
    };
    actions[value]?.();
  }

  function onOverflowChecked(value: string, checked: boolean): void {
    const key = value as WatchlistColumnKey;
    if (checked === columns[key]) return;
    onToggleColumn(key);
  }
</script>

{#snippet listRow(list: ListSummary)}
  <div class="atlas-watchlist__menu-row" class:is-active={list.id === activeId} role="none">
    <MenuItem
      class="atlas-watchlist__menu-item"
      aria-current={list.id === activeId ? "true" : undefined}
      onSelect={() => {
        switcherOpen = false;
        onSelect(list.id);
      }}
    >
      {#if list.color}
        <span class="atlas-watchlist__menu-color" aria-hidden="true">
          <ColorRibbon color={list.color} />
        </span>
      {/if}
      <span class="atlas-watchlist__menu-title">{listLabel(list)}</span>
      <span class="atlas-watchlist__menu-count">{list.count ?? 0}</span>
    </MenuItem>
    <Button
      class="atlas-watchlist__favorite-toggle"
      data-favorite={favorites.includes(list.id) ? "" : undefined}
      tabindex={-1}
      aria-label={favorites.includes(list.id)
        ? `Remove ${list.title} from favorites`
        : `Add ${list.title} to favorites`}
      aria-pressed={favorites.includes(list.id)}
      title={favorites.includes(list.id) ? "Remove from favorites" : "Add to favorites"}
      onclick={(event) => {
        event.stopPropagation();
        onToggleFavorite(list.id);
      }}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M12 3.2l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8L12 3.2Z"
          fill={favorites.includes(list.id) ? "currentColor" : "none"}
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linejoin="round"
        ></path>
      </svg>
    </Button>
  </div>
{/snippet}

<header class="atlas-watchlist__header">
  <div class="atlas-watchlist__switcher">
    <Menu
      bind:open={switcherOpen}
      onOpenChange={(next) => {
        if (next) onRefreshLists();
      }}
      onAction={onSwitcherAction}
    >
      <MenuTrigger class="atlas-watchlist__switcher-button" {disabled}>
        {#if activeColor}
          <span class="atlas-watchlist__switcher-color" aria-hidden="true">
            <ColorRibbon color={activeColor} />
          </span>
        {/if}
        <span class="atlas-watchlist__switcher-title">{activeLabel}</span>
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
      <MenuContent class="atlas-watchlist__switcher-menu" align="start" sideOffset={4}>
        <MenuItem value="add-list" class="atlas-watchlist__menu-action">
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path
              d="M3 2.5h6l4 4v7H3zM9 2.5v4h4M8 8v4M6 10h4"
              fill="none"
              stroke="currentColor"
              stroke-width="1.3"
              stroke-linecap="round"
              stroke-linejoin="round"
            ></path>
          </svg>
          <span>Create new list…</span>
        </MenuItem>
        <MenuItem value="add-combo" class="atlas-watchlist__menu-action">
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <rect
              x="2.5"
              y="5.5"
              width="8"
              height="8"
              rx="1"
              fill="none"
              stroke="currentColor"
              stroke-width="1.3"
            ></rect>
            <path
              d="M5.5 5.5v-2a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2"
              fill="none"
              stroke="currentColor"
              stroke-width="1.3"
              stroke-linecap="round"
            ></path>
          </svg>
          <span>Add combo list…</span>
        </MenuItem>
        {#if activeList}
          <MenuItem value="rename" class="atlas-watchlist__menu-action">
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path
                d="m10.8 2.7 2.5 2.5L5.5 13H3v-2.5zM9.5 4l2.5 2.5"
                fill="none"
                stroke="currentColor"
                stroke-width="1.3"
                stroke-linecap="round"
                stroke-linejoin="round"
              ></path>
            </svg>
            <span>Rename</span>
          </MenuItem>
          <MenuItem value="delete" class="atlas-watchlist__menu-action" destructive>
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path
                d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.7 9h5.6l.7-9"
                fill="none"
                stroke="currentColor"
                stroke-width="1.3"
                stroke-linecap="round"
                stroke-linejoin="round"
              ></path>
            </svg>
            <span>{activeList.kind === "combo" ? "Delete combo" : "Delete list"}</span>
          </MenuItem>
        {/if}
        {#if activeList?.kind === "host"}
          <MenuItem value="add-section" class="atlas-watchlist__menu-action">
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <rect
                x="2.5"
                y="3"
                width="11"
                height="3.5"
                rx="0.5"
                fill="none"
                stroke="currentColor"
                stroke-width="1.3"
              ></rect>
              <rect
                x="2.5"
                y="9.5"
                width="11"
                height="3.5"
                rx="0.5"
                fill="none"
                stroke="currentColor"
                stroke-width="1.3"
              ></rect>
            </svg>
            <span>Add section</span>
          </MenuItem>
        {/if}

        <MenuSeparator />

        {#if favoriteLists.length}
          <div class="atlas-watchlist__menu-label">Favorites</div>
          {#each favoriteLists as list (list.id)}
            {@render listRow(list)}
          {/each}
          {#if otherLists.length}
            <MenuSeparator />
            <div class="atlas-watchlist__menu-label">Lists</div>
            {#each otherLists as list (list.id)}
              {@render listRow(list)}
            {/each}
          {/if}
        {:else}
          {#each otherLists as list (list.id)}
            {@render listRow(list)}
          {/each}
        {/if}
      </MenuContent>
    </Menu>
  </div>

  <div class="atlas-watchlist__header-actions">
    <Button
      class="atlas-watchlist__header-action"
      title={addSymbolDisabled ? "Combos are read-only" : "Add symbol"}
      aria-label={addSymbolDisabled ? "Combos are read-only" : "Add symbol"}
      disabled={addSymbolDisabled}
      onclick={onAddSymbol}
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
    </Button>
    <div class="atlas-watchlist__overflow">
      <Menu
        bind:open={overflowOpen}
        onOpenChange={(next) => {
          if (next !== overflowOpen) onToggleOverflow();
        }}
        onAction={onOverflowAction}
        onCheckedChange={(checked, details) => onOverflowChecked(String(details.value), checked)}
      >
        <MenuTrigger
          class="atlas-watchlist__header-action atlas-watchlist__overflow-button"
          aria-label="Watchlist actions"
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <circle cx="3.2" cy="8" r="1.25" fill="currentColor"></circle>
            <circle cx="8" cy="8" r="1.25" fill="currentColor"></circle>
            <circle cx="12.8" cy="8" r="1.25" fill="currentColor"></circle>
          </svg>
        </MenuTrigger>
        <MenuContent side="bottom" align="end" sideOffset={4}>
          <MenuItem value="add-list">Add new list</MenuItem>
          <MenuItem value="add-combo">Add combo list</MenuItem>
          {#if activeList?.kind === "host"}
            <MenuItem value="add-section">Add section</MenuItem>
          {/if}
          {#if activeList}
            <MenuSeparator />
            {#if activeList.kind === "host"}
              <MenuItem value="rename">Rename list</MenuItem>
              <MenuItem value="delete" destructive>Delete list</MenuItem>
            {:else}
              <MenuItem value="edit-combo">Edit combo</MenuItem>
              <MenuItem value="delete-combo" destructive>Delete combo</MenuItem>
            {/if}
          {/if}
          <MenuSeparator />
          <MenuGroup>
            <MenuGroupLabel>Show columns</MenuGroupLabel>
            {#each columnOptions as column (column.key)}
              <MenuCheckboxItem value={column.key} checked={columns[column.key]}>
                <MenuItemIndicator keepMounted>
                  <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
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
        </MenuContent>
      </Menu>
    </div>
  </div>
</header>
