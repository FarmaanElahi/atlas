# Inventory — Watchlist

Status: **complete for this group.** 69 elements. Master index:
[../inventory.md](../inventory.md).

---

### WL-01 · Page shell

- file: `src/core/pages/watchlist/Watchlist.svelte:1227-1370`
- kind: page-shell
- markup: `div.atlas-page.atlas-watchlist` > header + favorites + body + footer
- interactions: document keydown for Delete/Backspace on the selected row, and Escape for the switcher and overflow menus (1028-1103). Outside `pointerdown` closes both menus (1040-1044).
- states: loading / error / empty / no-active / ready (173-183). Error text renders in the table region.
- a11y gaps: no landmarks, no skip link. Delete depends on `selectedRowSymbol`, which is set only by pointer or arrow keys. Escape never closes the context menu, palette, or dialog.
- css: `.atlas-page`, `.atlas-watchlist`, `.atlas-watchlist__body`, `.atlas-watchlist__footer`

### WL-02 · Page header bar

- file: `WatchlistHeader.svelte:143-375`
- kind: header
- markup: `header.atlas-watchlist__header` > switcher + actions
- a11y gaps: title is not a heading. No region label.
- css: `.atlas-watchlist__header`, `.atlas-watchlist__header-actions`

### WL-03 · List switcher trigger

- file: `WatchlistHeader.svelte:145-171`
- kind: button
- markup: `button[aria-haspopup=menu][aria-expanded][aria-controls]` > title + chevron
- interactions: native click toggles. Focus returns after Escape (Watchlist.svelte:985) and after picking a list (137-140).
- states: disabled with no lists. `aria-expanded`. `.is-open` chevron. Hover.
- a11y gaps: name is only the list title, so it does not say "switch watchlist". `aria-controls` points at a missing id while closed.
- css: `.atlas-watchlist__switcher-button`, `.atlas-watchlist__switcher-title`

### WL-04 · Chevron caret

- files: `WatchlistHeader.svelte:156-170`, `WatchlistSection.svelte:30-39`, `WatchlistContextMenu.svelte:245-254`
- kind: other
- markup: `svg.atlas-watchlist__chevron[aria-hidden]` and `svg.atlas-watchlist__context-chevron[aria-hidden]`
- states: `.is-open` (header), `.is-collapsed` (section). The context chevron never reflects open state.
- css: `.atlas-watchlist__chevron`, `.atlas-watchlist__context-chevron`
- note: no icon component or set. Every icon is an inline SVG.

### WL-05 · Watchlist switcher menu

- file: `WatchlistHeader.svelte:173-236`
- kind: menu
- markup: `div#atlas-watchlist-menu[role=menu]` > `div[role=none]` > `button[role=menuitem]` + favorite toggle
- interactions: focus moves to the current item after `tick()` (73-87). ArrowDown/Up/Home/End rove (103-135). Escape and Tab close and restore focus.
- states: open/closed, `.is-active`, `aria-current`.
- a11y gaps: roving selects only `.atlas-watchlist__menu-item`, so the star buttons are unreachable. The menu contains a non-menuitem button. Selection uses `aria-current`, not `aria-checked`. No typeahead. Arrows do not wrap.
- css: `.atlas-watchlist__menu`, `.atlas-watchlist__menu-row`, `.atlas-watchlist__menu-item`, `.atlas-watchlist__menu-title`

### WL-06 · List menu item

- file: `WatchlistHeader.svelte:186-207`
- kind: button
- markup: `button[role=menuitem][aria-current]` > title + check
- interactions: native Enter/Space. Arrow-reachable.
- states: `.is-active`, hover, check icon when active.
- a11y gaps: selection exposed only as `aria-current` on a menuitem. Check icon is `aria-hidden` with no text alternative.
- css: `.atlas-watchlist__menu-item`, `.atlas-watchlist__menu-title`, `.atlas-watchlist__check`

### WL-07 · Favorite star toggle

- file: `WatchlistHeader.svelte:208-232`
- kind: icon-button
- markup: `button.atlas-watchlist__favorite-toggle[aria-pressed][aria-label][title][tabindex=-1]`
- interactions: pointer only. `stopPropagation`.
- states: `.is-favorite`, `aria-pressed`, label swaps add/remove. Focus-visible CSS exists but is unreachable.
- a11y gaps: `tabindex="-1"` makes it unreachable by keyboard. No menuitem role inside `role="menu"`. Favoriting is mouse-only.
- css: `.atlas-watchlist__favorite-toggle`

### WL-08 · Add-symbol icon button

- file: `WatchlistHeader.svelte:240-257`
- kind: icon-button
- markup: `button.atlas-watchlist__header-action[aria-label][title]` > plus SVG
- states: disabled for combos, with the label "Combos are read-only". Hover, focus-visible.
- a11y gaps: `title` duplicates `aria-label`.
- css: `.atlas-watchlist__header-action`

### WL-09 · Overflow trigger

- file: `WatchlistHeader.svelte:259-273`
- kind: icon-button
- markup: `button[aria-haspopup=menu][aria-expanded][aria-label]` > three dots
- a11y gaps: no `aria-controls`. No shortcut to open.
- css: `.atlas-watchlist__header-action`, `.atlas-watchlist__overflow-button`, `.atlas-watchlist__overflow`

### WL-10 · Overflow menu

- file: `WatchlistHeader.svelte:275-372`
- kind: menu
- markup: `div[role=menu]` > menuitem, menuitemcheckbox, `div.atlas-watchlist__menu-divider`, `span.atlas-watchlist__menu-label`
- interactions: focuses the first item after `tick()` (89-101). **No keydown handler.** Escape is handled by Watchlist.svelte's document listener.
- states: open/closed only. Items have hover/focus CSS but no disabled props.
- a11y gaps: no arrow keys, no Home/End, no typeahead, no Tab-to-close. Every item is its own tab stop. Dividers are divs without `role="separator"`. The "Show columns" label is a bare span.
- css: `.atlas-watchlist__overflow-menu`, `.atlas-watchlist__overflow-item`

### WL-11 · Overflow action item

- file: `WatchlistHeader.svelte:282-343`
- kind: button
- markup: `button.atlas-watchlist__menu-item.atlas-watchlist__overflow-item[role=menuitem]` for Add list, Add combo, Add section, Rename, Delete list, Edit combo, Delete combo
- states: section and host-list items render conditionally. `.is-danger` on both deletes. Hover, focus-visible.
- a11y gaps: all items are separate tab stops. Destructive items are plain menuitems with a color modifier and no confirmation hint.
- css: `.atlas-watchlist__menu-item`, `.atlas-watchlist__overflow-item`, `.is-danger`

### WL-12 · Menu divider

- files: `WatchlistHeader.svelte:309, 346`; `WatchlistContextMenu.svelte:218, 279, 300, 325, 366`
- kind: other
- markup: `div.atlas-watchlist__menu-divider` / `div.atlas-watchlist__context-divider`
- a11y gaps: no `role="separator"`. Two classes for one visual element.
- css: `.atlas-watchlist__menu-divider`, `.atlas-watchlist__context-divider`

### WL-13 · "Show columns" label

- file: `WatchlistHeader.svelte:347`
- kind: other
- markup: `span.atlas-watchlist__menu-label`
- a11y gaps: not a presentation role or a labelled group. The following four checkbox items have no group name.
- css: `.atlas-watchlist__menu-label`

### WL-14 · Column visibility toggle

- file: `WatchlistHeader.svelte:349-369`
- kind: checkbox
- markup: `button[role=menuitemcheckbox][aria-checked]` > label + check
- interactions: native. The menu stays open after toggling.
- a11y gaps: focus does not return after activation. Not in a labelled group.
- css: `.atlas-watchlist__menu-item`, `.atlas-watchlist__overflow-item`, `.atlas-watchlist__check`

### WL-15 · Favorites strip

- file: `WatchlistFavorites.svelte:23-43`
- kind: other
- markup: `div[role=list][aria-label="Favorite watchlists"]` > `button.atlas-watchlist__favorite`
- interactions: horizontal scroll only. No roving focus.
- states: hidden when no favorites resolve.
- a11y gaps: bare buttons with no `role="listitem"` inside `role="list"`. No arrow keys.
- css: `.atlas-watchlist__favorites`

### WL-16 · Favorite list chip

- file: `WatchlistFavorites.svelte:26-41`
- kind: button
- markup: `button[title][aria-label]` > ribbon SVG or initial
- states: `.is-active` inverted colors. Hover only when not active. Focus-visible.
- a11y gaps: no `aria-current` or `aria-pressed`. Color is the only active cue. The initial is `aria-hidden`.
- css: `.atlas-watchlist__favorite`, `.atlas-watchlist__favorite-initial`, `.atlas-color-ribbon`

### WL-17 · Column header row

- file: `WatchlistTable.svelte:252-370`
- kind: table
- markup: `div.atlas-watchlist__columns[role=row]` > color sort + `span[role=columnheader]`
- a11y gaps: `role="row"` and `role="columnheader"` with **no** `role="table"`, `"grid"`, or `"rowgroup"` ancestor. The ARIA table structure is invalid.
- css: `.atlas-watchlist__columns`, `.has-sort-restore`

### WL-18 · Column header cell

- file: `WatchlistTable.svelte:273-341`
- kind: table
- markup: `span[role=columnheader][tabindex=-1][data-column][aria-sort]`
- states: `aria-sort` ascending/descending/none. `.is-right` alignment.
- a11y gaps: a focusable `tabindex="-1"` header with no key handler. The real control is a nested button that does not expose direction. No `aria-colindex`.
- css: `.atlas-watchlist__column`, `.is-right`

### WL-19 · Column sort button

- file: `WatchlistTable.svelte:280-293, 315-328`
- kind: button
- markup: `button.atlas-watchlist__column-sort[aria-label="Sort by …"]` > label + arrow
- interactions: native. Cycles asc → desc → asc. Color has a third state (Watchlist.svelte:483-509).
- states: disabled when `!canSort`. Hover, focus-visible. Arrow only on the active key.
- a11y gaps: direction change is not announced. `aria-sort` is on the parent. The label is fixed regardless of direction.
- css: `.atlas-watchlist__column-sort`, `.atlas-watchlist__sort-arrow`

### WL-20 · Sort direction arrow

- file: `WatchlistTable.svelte:268-271, 289-291, 323-327`
- kind: other
- markup: `span[aria-hidden]` containing the literal text "↑" or "↓"
- a11y gaps: state is invisible to AT. The button label never mentions direction.
- css: `.atlas-watchlist__sort-arrow`, `.atlas-watchlist__color-sort-arrow`

### WL-21 · Color sort button

- file: `WatchlistTable.svelte:253-272`
- kind: button
- markup: `button[aria-label="Sort by color"][title]` > ribbon + arrow
- interactions: three-state cycle: asc → desc → original order.
- states: `.is-active`. Disabled when `!canSort`. Ribbon is `visibility:hidden` until row hover or focus-visible (1437-1446).
- a11y gaps: no visible text. The three-state mode exists only in `title`. The hit target is 13×14px.
- css: `.atlas-watchlist__color-sort`, `.atlas-watchlist__color-sort-arrow`, `.atlas-color-ribbon`

### WL-22 · Column resizer

- file: `WatchlistTable.svelte:295-303, 330-338`
- kind: other
- markup: `button[aria-label="Resize … column"][title="Drag to resize"]`, an empty 9px absolute strip
- interactions: pointer drag reallocates width between two neighbors (150-200). **No click handler, so Enter and Space do nothing.**
- states: hover and focus-visible highlight. `is-active` boundary while dragging. Widths persist.
- a11y gaps: not keyboard operable at all. No `role="separator"`, no `aria-orientation`, no `aria-valuenow`.
- css: `.atlas-watchlist__column-resizer`, `.atlas-watchlist__grid-line.is-active`

### WL-23 · Resize boundary grid line

- file: `WatchlistTable.svelte:233-250`
- kind: other
- markup: `div[aria-hidden]` > `span.atlas-watchlist__grid-line-cell` > `span.atlas-watchlist__grid-line`
- states: `.is-active` 2px accent line while hovered or dragging.
- css: `.atlas-watchlist__grid-lines`, `.atlas-watchlist__grid-line-cell`, `.atlas-watchlist__grid-line`

### WL-24 · Sort restore button

- file: `WatchlistTable.svelte:342-369`
- kind: icon-button
- markup: `button[aria-label="Restore watchlist order"][title]` > circular arrow
- states: only when a sort snapshot exists. Hover, focus-visible.
- a11y gaps: appears and disappears with no announcement. No `aria-controls`.
- css: `.atlas-watchlist__sort-restore`

### WL-25 · Rows viewport

- file: `WatchlistTable.svelte:372-418`
- kind: table
- markup: `div#atlas-watchlist-rows.atlas-watchlist__rows` > row wraps or sections
- interactions: scroll container. `navigateTableRows` scopes to `.atlas-watchlist__rows` and `.atlas-watchlist__row`.
- a11y gaps: no `role="rowgroup"` or list role. Rows are `<button>`s, so there is no table model. The shared id is the `aria-controls` target of every section toggle.
- css: `.atlas-watchlist__rows`

### WL-26 · Table status message

- file: `WatchlistTable.svelte:224-231`
- kind: other
- markup: `div.atlas-watchlist__state` with "Loading watchlist…", the error, "No watchlists available.", or "No active watchlist."
- a11y gaps: no `role="status"`, no live region, no `aria-busy`. Loading and failures are silent.
- css: `.atlas-watchlist__state`

### WL-27 · Empty watchlist state

- file: `WatchlistTable.svelte:373-390`
- kind: empty-state
- markup: `div.atlas-watchlist__state.is-empty` > text + action button
- a11y gaps: not announced when the list empties.
- css: `.atlas-watchlist__state`, `.is-empty`

### WL-28 · Empty-state add button

- file: `WatchlistTable.svelte:377-388`
- kind: button
- markup: `button.atlas-watchlist__empty-action` > plus + "Add symbol"
- css: `.atlas-watchlist__empty-action`

### WL-29 · Watchlist row

- file: `WatchlistRow.svelte:157-227`
- kind: table-row
- markup: `div.atlas-watchlist__row-wrap.is-selected` > `button.atlas-watchlist__row[aria-current][title]` > symbol cell + quote cells
- interactions: click selects and sets the chart symbol. Delete/Backspace deletes. `navigateTableRows` moves focus with ArrowDown/Up/Home/End **and also changes the chart symbol**.
- states: `.is-selected`, `aria-current`, `is-positive`/`is-negative`, hover border, focus outline, per-row `logoFailed`.
- a11y gaps: one giant `<button>` wraps every cell, so column data cannot be read per column. `aria-current` is used as selection. Arrow navigation has a side effect. `pointer-events: none` on children makes text unselectable.
- css: `.atlas-watchlist__row-wrap`, `.atlas-watchlist__row`, `.is-selected`, `.atlas-watchlist__symbol-cell`, `.atlas-watchlist__name`

### WL-30 · Symbol avatar

- files: `WatchlistRow.svelte:173-185`, `WatchlistAddSymbol.svelte:337-348`, `SymbolSearchDialog.svelte:236-247`
- kind: other
- markup: `img.atlas-watchlist__logo[alt=""]` or `span.atlas-watchlist__monogram[aria-hidden]`
- states: logo loaded / failed, per-instance state. Monogram fallback.
- css: `.atlas-watchlist__logo`, `.atlas-watchlist__monogram`, `.atlas-watchlist__result-avatar`
- note: the same fallback logic exists in three files.

### WL-31 · Quote cell

- file: `WatchlistRow.svelte:190-226`
- kind: stat
- markup: `span.atlas-watchlist__quote[data-column][data-sort-value][title]` for Last, Change, Change %, Turnover
- states: `.is-positive` / `.is-negative`. An em dash when missing. `data-sort-value` feeds sorting.
- a11y gaps: color-only gain/loss, no screen-reader "up/down". No units in the accessible text. No column headers associated.
- css: `.atlas-watchlist__quote`, `.is-positive`, `.is-negative`

### WL-32 · Halal status dot

- file: `HalalStatusDot.svelte:17-23`
- kind: status-dot
- markup: `span.atlas-halal-dot[data-status][title][aria-label][aria-hidden]`
- states: halal / non-halal / unverified. Label only when an earnings date exists, otherwise `aria-hidden`.
- a11y gaps: the halal verdict is **never announced**. The only label is the earnings date. Not focusable, so the tooltip is mouse-only.
- css: `.atlas-halal-dot`, `[data-status]`

### WL-33 · Earnings flag

- file: `EarningsFlag.svelte:14-31`
- kind: badge
- markup: `span.atlas-earnings-flag.is-active[title][aria-label][aria-hidden]` > flag SVG
- a11y gaps: not focusable, `title`-only. Duplicates the halal dot's earnings label, so the date can be announced twice.
- css: `.atlas-earnings-flag`, `.is-active`

### WL-34 · Row and section delete button

- files: `WatchlistRow.svelte:229-253`, `WatchlistSection.svelte:43-61`
- kind: icon-button
- markup: `button.atlas-watchlist__row-delete[tabindex=-1][aria-label][title]` > trash SVG
- interactions: pointer only. The row variant stops propagation.
- states: `opacity:0; pointer-events:none` until hover (1606-1615, 1961). Red on hover.
- a11y gaps: `tabindex="-1"` plus hidden-until-hover makes it unreachable without a mouse. No confirmation. The same trash path is copy-pasted in three files.
- css: `.atlas-watchlist__row-delete`

### WL-35 · Section row

- file: `WatchlistSection.svelte:20-41`
- kind: table-row
- markup: `div.atlas-watchlist__section-wrap` > `button[aria-expanded][aria-controls="atlas-watchlist-rows"]` > chevron + title
- interactions: Enter/Space toggles. Delete/Backspace deletes. `onNavigate` is never wired.
- states: `.is-collapsed`, `aria-expanded`, hover.
- a11y gaps: not a heading, so sections are absent from the heading outline. Every section points `aria-controls` at the same container. ArrowDown from a section does nothing.
- css: `.atlas-watchlist__section-wrap`, `.atlas-watchlist__section`, `.is-collapsed`

### WL-36 · Footer symbol count

- file: `Watchlist.svelte:1361-1369`
- kind: stat
- markup: `footer` > `span`
- a11y gaps: no `role="status"`, so the count change after add or delete is not announced.
- css: `.atlas-watchlist__footer`

### WL-37 · Context menu

- file: `WatchlistContextMenu.svelte:158-165`
- kind: context-menu
- markup: `div[role=menu][aria-label]` at pointer coordinates
- interactions: opens on `contextmenu`. Position is clamped on mount (57-58). Outside `pointerdown` closes. Escape closes (68-70).
- states: `busy` disables most items. No loading indicator.
- a11y gaps: **no focus is moved into the menu**, no arrow keys, no trap, no focus restore. Items are reachable only by Tab. `role="menu"` wraps non-menu content. No `aria-haspopup` on the row.
- css: `.atlas-watchlist__context`

### WL-38 · Context menu flag header

- file: `WatchlistContextMenu.svelte:166-188`
- kind: other
- markup: `div.atlas-watchlist__context-flag` > title + shortcut glyph
- a11y gaps: a generic div inside `role="menu"`. The shortcut glyph implies a shortcut that does not exist.
- css: `.atlas-watchlist__context-flag`, `.atlas-watchlist__context-title`, `.atlas-watchlist__context-shortcut`

### WL-39 · Flag color swatch

- file: `WatchlistContextMenu.svelte:190-205`
- kind: color-swatch
- markup: `div[role=group]` > `button[role=menuitemradio][aria-checked][aria-label]`
- interactions: native. Sets the color and closes.
- states: `.is-selected` ring, `aria-checked`, disabled while busy.
- a11y gaps: no arrow keys inside the group. Focus never lands on the checked swatch. After activation focus falls to `<body>`.
- css: `.atlas-watchlist__context-colors`, `.atlas-watchlist__context-swatch`, `.is-selected`

### WL-40 · Unflag item

- file: `WatchlistContextMenu.svelte:208-216`
- kind: button
- markup: `button[role=menuitem][disabled]`
- states: disabled with no color or while busy.
- css: `.atlas-watchlist__context-item`, `.atlas-watchlist__context-unflag`

### WL-41 · Add-to-watchlist submenu trigger

- file: `WatchlistContextMenu.svelte:220-255`
- kind: button
- markup: `button[role=menuitem][aria-expanded]` > icon + label + chevron
- interactions: native. The flyout flips upward on overflow (121-135).
- states: `aria-expanded`. No busy state.
- a11y gaps: no `aria-haspopup="menu"`, no `aria-controls`. No ArrowRight/Left. No focus transfer into the flyout.
- css: `.atlas-watchlist__context-submenu-wrap`, `.atlas-watchlist__context-item`, `.atlas-watchlist__context-icon`, `.atlas-watchlist__context-chevron`

### WL-42 · Add-to-list flyout

- file: `WatchlistContextMenu.svelte:257-321`
- kind: menu
- markup: `div[role=menu]` > checkboxes and items
- interactions: mouse only for opening. Native Tab inside.
- states: scrolls internally, hidden scrollbar.
- a11y gaps: `role="menu"` containing native checkboxes and labels is invalid. Hidden scrollbar removes the affordance. No focus on open.
- css: `.atlas-watchlist__context-flyout`, `.atlas-watchlist__context-checks`

### WL-43 · Add-to-list checkbox row

- file: `WatchlistContextMenu.svelte:265-277`
- kind: checkbox
- markup: `label` > `input[type=checkbox][disabled]` + title
- a11y gaps: "current list" has no ARIA representation. Every toggle is a tab stop inside a menu. The checkbox is hand-drawn with `appearance:none` and a clip-path, so forced-colors loses the check.
- css: `.atlas-watchlist__context-check`, `.is-current`

### WL-44 · Context action item

- file: `WatchlistContextMenu.svelte:281-364, 368-389`
- kind: button
- markup: `button[role=menuitem][disabled]` for Focus, Create list, Add section, Add symbol, Delete
- states: Focus, Create, and Add section respect `busy`. **Add symbol and Delete do not.** `.is-danger` on Delete.
- a11y gaps: inconsistent disabled handling. Delete has no confirmation. No `aria-haspopup="dialog"` on "Create new list…".
- css: `.atlas-watchlist__context-item`, `.atlas-watchlist__context-icon`, `.atlas-watchlist__context-label`, `.is-danger`

### WL-45 · Modal dialog shell

- files: `WatchlistAddSymbol.svelte:261-268`, `WatchlistCreateList.svelte:51-59`, `WatchlistAddSection.svelte:48-56`, `WatchlistCreateCombo.svelte:71-79`, `WatchlistConfirm.svelte:46-54`
- kind: dialog
- markup: `dialog.atlas-watchlist__dialog[aria-label][oncancel]` > body or form
- interactions: `showModal()` on mount gives a native trap and inert background. Escape fires `cancel`, routed to `close()`. No backdrop close.
- states: `.is-compact` for four dialogs. AddSymbol is 840px wide.
- a11y gaps: **AddSymbol has no accessible name.** The other four pass `aria-label`. No `aria-labelledby` at the visible title. No `aria-busy`. Background scroll is not locked.
- css: `.atlas-watchlist__dialog`, `.is-compact`, `.atlas-watchlist__dialog-body`

### WL-46 · Dialog title bar

- files: five dialog files, lines above
- kind: header
- markup: `div.atlas-watchlist__panel-header` > title span + close button
- a11y gaps: title is a `<span>`, never referenced by `aria-labelledby`.
- css: `.atlas-watchlist__panel-header`

### WL-47 · Dialog close ×

- files: five dialog files
- kind: icon-button
- markup: `button.atlas-watchlist__panel-close[aria-label]` with the text "×"
- states: disabled while saving in four dialogs. **AddSymbol never disables it.**
- a11y gaps: literal glyph relies on `aria-label`. In WatchlistConfirm this is the element the browser focuses first, not Cancel.
- css: `.atlas-watchlist__panel-close`

### WL-48 · Dialog name input

- files: `WatchlistCreateList.svelte:75-86`, `WatchlistCreateCombo.svelte:95-106`, `WatchlistAddSection.svelte:72-82`
- kind: input
- markup: `label.atlas-watchlist__field` > span + `input[type=text][maxlength=80][disabled]`
- interactions: focused and selected on mount. Enter submits.
- a11y gaps: no `required` or `aria-required`. No `aria-invalid` or `aria-describedby` to the error paragraph. Validity is implied only by the disabled Save button.
- css: `.atlas-watchlist__field`, `.atlas-watchlist__field-input`

### WL-49 · Dialog Cancel button

- files: four dialog files
- kind: button
- markup: `button.atlas-watchlist__button[type=button][disabled]`
- states: disabled while saving. Hover, focus-visible.
- css: `.atlas-watchlist__button`

### WL-50 · Dialog primary submit

- files: four dialog files
- kind: button
- markup: `button.atlas-watchlist__button.is-primary` or `.is-danger[type=submit][disabled]`
- states: disabled when invalid or saving. Labels swap to "Saving…", "Adding…", "Deleting…".
- a11y gaps: no live region on the label change, no `aria-busy` on the form.
- css: `.atlas-watchlist__button`, `.is-primary`, `.is-danger`

### WL-51 · Dialog inline error

- files: four dialog files
- kind: other
- markup: `p.atlas-watchlist__panel-error`
- a11y gaps: no `role="alert"`, no live region, not linked to the input.
- css: `.atlas-watchlist__panel-error`

### WL-52 · Confirm message

- file: `WatchlistConfirm.svelte:69-72`
- kind: other
- markup: `p.atlas-watchlist__confirm-message`
- a11y gaps: no `role="alertdialog"`. Initial focus goes to ×, not Cancel. The destructive action is not described.
- css: `.atlas-watchlist__confirm-message`

### WL-53 · Symbol search field

- files: `WatchlistAddSymbol.svelte:282-310`, `SymbolSearchDialog.svelte:181-209`
- kind: input
- markup: `form` > search icon + `input[type=search][aria-label="Search symbols"]`
- interactions: 250ms debounce. ArrowDown/Up move the visual selection (wrapping in AddSymbol, clamped in the generic dialog). Enter activates. Escape is not handled locally, so it closes the whole dialog and discards the query.
- states: `searching` when no results. Clearing resets. Generation guard drops stale responses.
- a11y gaps: no `role="combobox"`, no `aria-expanded`, `aria-controls`, `aria-autocomplete`, or `aria-activedescendant`. The highlighted row is never announced. No live count.
- css: `.atlas-watchlist__dialog-search`

### WL-54 · Search icon

- files: `WatchlistAddSymbol.svelte:289-299`, `SymbolSearchDialog.svelte:188-198`
- kind: other
- markup: `svg[aria-hidden]` magnifier
- css: `.atlas-watchlist__dialog-search-icon`

### WL-55 · Results column labels

- files: `WatchlistAddSymbol.svelte:312-315`, `SymbolSearchDialog.svelte:211-214`
- kind: other
- markup: `div.atlas-watchlist__dialog-columns` > two spans
- a11y gaps: loose words between the input and the list, with no structure.
- css: `.atlas-watchlist__dialog-columns`

### WL-56 · "Searching…" line

- files: `WatchlistAddSymbol.svelte:321-322`, `SymbolSearchDialog.svelte:220-221`
- kind: other
- markup: `div.atlas-watchlist__dialog-message`
- a11y gaps: no `role="status"`. Search progress is silent.
- css: `.atlas-watchlist__dialog-message`

### WL-57 · Search result row

- files: `WatchlistAddSymbol.svelte:324-330`, `SymbolSearchDialog.svelte:223-232`
- kind: table-row
- markup: `div.atlas-watchlist__result-row[aria-selected][data-result-key]` (**no role**) > symbol + description + actions
- interactions: AddSymbol rows are not clickable. The generic dialog wires `onclick` to pick and `onmouseenter` to move the active index.
- states: `.is-selected`, hover, insert accent bar, `.is-pickable`.
- a11y gaps: `aria-selected` on a role-less div is invalid. No option or row role, no `tabindex`, no `aria-activedescendant`. Hover changes what Enter will do. Keyboard users get no selectable feedback.
- css: `.atlas-watchlist__result-row`, `.is-selected`, `.is-pickable`

### WL-58 · Result add button

- file: `WatchlistAddSymbol.svelte:406-423`
- kind: icon-button
- markup: `button.atlas-watchlist__result-add[title][aria-label][disabled]` > plus
- states: disabled while a write is in flight. Hover, focus-visible.
- a11y gaps: disabled is the only busy feedback. Failures go to a global dialog error.
- css: `.atlas-watchlist__result-add`

### WL-59 · Result focus button

- file: `WatchlistAddSymbol.svelte:360-385`
- kind: icon-button
- markup: `button.atlas-watchlist__result-focus[title][aria-label][disabled]` > crosshair
- states: only for symbols already in the list.
- css: `.atlas-watchlist__result-focus`

### WL-60 · Result remove button

- file: `WatchlistAddSymbol.svelte:386-404`
- kind: icon-button
- markup: `button.atlas-watchlist__result-delete[title][aria-label][disabled]` > trash
- a11y gaps: destructive action with no confirm and no undo.
- css: `.atlas-watchlist__result-delete`

### WL-61 · No-match empty state

- files: `WatchlistAddSymbol.svelte:428-450`, `SymbolSearchDialog.svelte:264-286`
- kind: empty-state
- markup: `div.atlas-watchlist__dialog-empty` > ghost SVG + text
- a11y gaps: not announced. The 120×120 ghost is copy-pasted in both files.
- css: `.atlas-watchlist__dialog-empty`, `.atlas-watchlist__dialog-ghost`

### WL-62 · Combo member list group

- file: `WatchlistCreateCombo.svelte:108-124`
- kind: other
- markup: `div.atlas-watchlist__combo-lists` > label + checkbox rows
- a11y gaps: no `fieldset` or `legend`, no group role, so the checkbox group is unnamed.
- css: `.atlas-watchlist__combo-lists`, `.atlas-watchlist__field-label`

### WL-63 · Combo member checkbox row

- file: `WatchlistCreateCombo.svelte:111-119`
- kind: checkbox
- markup: `label.atlas-watchlist__combo-option` > `input[type=checkbox]` + title
- states: disabled while saving.
- a11y gaps: no `aria-describedby` to the "Select at least one list." hint.
- css: `.atlas-watchlist__combo-option`

### WL-64 · Combo notice

- file: `WatchlistCreateCombo.svelte:121-128`
- kind: other
- markup: `span.atlas-watchlist__panel-state` and `p.atlas-watchlist__panel-state`
- a11y gaps: the validation hint is not announced and not linked to the disabled Save button.
- css: `.atlas-watchlist__panel-state`

### WL-65 · Color ribbon glyph

- file: `ColorRibbon.svelte:13-25`
- kind: color-swatch
- markup: `svg.atlas-color-ribbon[aria-hidden][focusable=false]` > pennant path
- states: `currentColor` from the palette. Falls back to `--atlas-ribbon-empty`.
- css: `.atlas-color-ribbon`

### WL-66 · Symbol color ribbon trigger

- file: `SymbolColorRibbon.svelte:164-177`
- kind: button
- markup: `div.atlas-symbol-color-ribbon` > `button[aria-haspopup=menu][aria-expanded][aria-label][title]`
- interactions: left click clears the color if set, else applies the last color, else opens the palette. Right click always opens the palette.
- states: `.is-empty`, `.is-open`, `aria-expanded`.
- a11y gaps: **no keyboard path to open the palette.** Enter and Space run the click handler. No `aria-controls`.
- css: `.atlas-symbol-color-ribbon`, `.is-empty`, `.is-open`, `.atlas-symbol-color-ribbon__button`

### WL-67 · Symbol color palette

- file: `SymbolColorRibbon.svelte:179-211`
- kind: popover
- markup: `div[role=menu]` > header + swatches, fixed position
- interactions: clamped on open (153-161). Outside `pointerdown` closes. Escape closes.
- states: `.is-context` when opened by right click.
- a11y gaps: `aria-haspopup="menu"` but focus never enters. No arrow keys, no focus restore. Closing destroys the focused swatch, so focus falls to `<body>`. **One document listener pair per visible row.**
- css: `.atlas-symbol-color-ribbon__palette`, `.is-context`, `.atlas-symbol-color-ribbon__swatches`

### WL-68 · Palette header text

- file: `SymbolColorRibbon.svelte:189-191`
- kind: other
- markup: `div.atlas-symbol-color-ribbon__header`
- a11y gaps: generic div inside `role="menu"`, not linked as the menu label.
- css: `.atlas-symbol-color-ribbon__header`

### WL-69 · Palette color choice

- file: `SymbolColorRibbon.svelte:193-209`
- kind: color-swatch
- markup: `button[role=menuitemradio][aria-checked][aria-label][title]` > swatch span
- states: `.is-selected`, `aria-checked`. **No `disabled` while busy.**
- a11y gaps: no arrow keys, no focus on open, busy not exposed, rapid clicks silently dropped.
- css: `.atlas-symbol-color-ribbon__choice`, `.is-selected`, `.atlas-symbol-color-ribbon__swatch`

---

## Duplication

| Pattern                                                                    | Where                                                                                                                                          |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Two dropdown menus with the same item markup, only one with roving focus   | `WatchlistHeader.svelte:173-236` vs `275-372`                                                                                                  |
| Two color-swatch grids over the same palette                               | `WatchlistContextMenu.svelte:190-205`, `SymbolColorRibbon.svelte:193-209`                                                                      |
| Two symbol-search dialogs with duplicated debounce, guard, rows, and ghost | `WatchlistAddSymbol.svelte:282-450`, `SymbolSearchDialog.svelte:181-287`                                                                       |
| Monogram initial helper, four copies                                       | `WatchlistRow.svelte:136-139`, `WatchlistAddSymbol.svelte:256-258`, `SymbolSearchDialog.svelte:160-162`, `WatchlistFavorites.svelte:18-20`     |
| Logo-failure bookkeeping, three copies                                     | `WatchlistRow.svelte:41,173-185`, `WatchlistAddSymbol.svelte:39,248-254`, `SymbolSearchDialog.svelte:34,152-158`                               |
| Same trash SVG path, three copies                                          | `WatchlistRow.svelte:242-251`, `WatchlistSection.svelte:51-60`, `WatchlistAddSymbol.svelte:394-403`                                            |
| Small form dialogs hand-rolled four times                                  | `WatchlistCreateList.svelte:51-103`, `WatchlistAddSection.svelte:48-99`, `WatchlistCreateCombo.svelte:71-141`, `WatchlistConfirm.svelte:46-83` |
| Viewport-clamped floating panel positioning, three places                  | `WatchlistContextMenu.svelte:57-58,131-134`, `SymbolColorRibbon.svelte:157-161`, `WatchlistHeader.svelte:121-135`                              |
| Custom checkbox skin duplicated                                            | `WatchlistContextMenu.svelte:265-277`, `WatchlistCreateCombo.svelte:111-119`                                                                   |
| Two divider classes, identical rule                                        | `WatchlistHeader.svelte:309,346` vs `WatchlistContextMenu.svelte:218,279,300,325,366`                                                          |
| Same "Flag/Unflag" heading, two menus                                      | `WatchlistContextMenu.svelte:167-168`, `SymbolColorRibbon.svelte:189-191`                                                                      |
| Sort arrows as literal text spans                                          | `WatchlistTable.svelte:268-271, 289-291, 323-327`                                                                                              |

## Counts

- Distinct elements: **69**
- Zero keyboard support: **4** (WL-07, WL-22, WL-34, WL-66). Many more are keyboard-poor rather than keyboard-dead.
