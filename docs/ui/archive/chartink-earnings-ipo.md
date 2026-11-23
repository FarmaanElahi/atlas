# Inventory — ChartInk, Earnings, IPO

Status: **complete for this group.** 83 elements, including 10 shared with
Watchlist. Master index: [../inventory.md](../inventory.md).

---

## ChartInk (`CI-*`)

### CI-01 · Page shell

- file: `src/core/pages/chartink/ChartInk.svelte:502-600`
- kind: page-shell
- markup: `div.atlas-page.atlas-chartink[data-layout]` > header + error + table + footer + dialogs + status div
- interactions: document keydown for number keys 1–9, scoped to focus inside the root. `IntersectionObserver` visibility gate. `ResizeObserver` sets layout. Children handle outside clicks.
- states: `data-layout="full|compact|tiny"` is computed but has no matching CSS. API-missing error state.
- a11y gaps: `data-layout` has no style rules. A plain div with no landmark or heading. The 1–9 shortcut is on the owner document and undiscoverable in the row UI.
- css: `.atlas-page`, `.atlas-chartink`

### CI-02 · Header

- file: `ChartInkHeader.svelte:137-387`
- kind: header
- markup: `header.atlas-watchlist__header.atlas-chartink__header` > switcher + actions
- interactions: document `pointerdown` closes both menus. Document Escape closes overflow first, then the scan menu, restoring focus.
- states: both menus open independently. Each toggle closes the other.
- a11y gaps: no banner role or heading. A click inside the header but outside a menu does not close an open menu.
- css: `.atlas-watchlist__header`, `.atlas-chartink__header`

### CI-03 · Scan switcher button

- file: `ChartInkHeader.svelte:139-167`
- kind: button
- markup: `button.atlas-watchlist__switcher-button[aria-haspopup=menu][aria-expanded][aria-controls]` > title + chevron
- interactions: click and native keys toggle. The chevron rotates. No ArrowDown-to-open.
- states: disabled with no scans. `aria-expanded`. `.is-open`.
- a11y gaps: the name is whatever scan is active, so the control has no stable name. `aria-controls` points at a missing node while closed.
- css: `.atlas-watchlist__switcher-button`, `.__switcher-title`, `.__chevron`

### CI-04 · Saved scans menu

- file: `ChartInkHeader.svelte:169-214`
- kind: menu
- markup: `div[role=menu]` > menuitem + divider + menuitem
- interactions: on open, focuses `[aria-current="true"]`. Escape closes and focuses the trigger. Outside pointerdown closes.
- states: `.is-active`, `aria-current`, check SVG. No disabled items.
- a11y gaps: **no arrow keys, no Home/End, no typeahead.** No focus target when no scan is active.
- css: `.atlas-watchlist__menu`, `.__menu-item`, `.__menu-title`, `.__check`, `.__menu-divider`

### CI-05 · Add scan header button

- file: `ChartInkHeader.svelte:218-234`
- kind: icon-button
- markup: `button.atlas-watchlist__header-action[aria-label="Add ChartInk scan"][title]` > SVG
- states: never disabled, **including when the ChartInk API is missing**.
- css: `.atlas-watchlist__header-action`

### CI-06 · Refresh scan button

- file: `ChartInkHeader.svelte:236-263`
- kind: icon-button
- markup: `button.atlas-watchlist__header-action.atlas-chartink__refresh[aria-label][title]` > SVG
- states: `disabled={loading || !activeScan}`. `.is-spinning`. Title has the last refresh time.
- a11y gaps: no `aria-busy`. Completion is not announced. Time exists only in `title`.
- css: `.atlas-watchlist__header-action`, `.atlas-chartink__refresh`, `.is-spinning`

### CI-07 · Overflow trigger

- file: `ChartInkHeader.svelte:265-281`
- kind: icon-button
- markup: `button[aria-haspopup=menu][aria-expanded][aria-controls][aria-label]`
- states: `aria-expanded`.
- a11y gaps: no label change between open and closed. No shortcut.
- css: `.atlas-watchlist__overflow-button`, `.atlas-chartink__overflow-button`

### CI-08 · Overflow menu

- file: `ChartInkHeader.svelte:283-383`
- kind: menu
- markup: `div[role=menu]` > menuitems, a danger menuitem, dividers, `menuitemcheckbox` items, plain `span` labels and values
- interactions: focuses the first item on open. Escape closes and refocuses the trigger. Items keep the menu open after toggling.
- states: `.is-danger`, `aria-checked` for halal and columns, "Updated" shows "Refreshing…".
- a11y gaps: **no arrow keys**, no Tab handling. Plain spans inside `role=menu`. Toggles are not announced. No max height, so the menu can overflow the panel.
- css: `.atlas-watchlist__overflow-menu`, `.__menu-item`, `.__overflow-item`, `.__menu-label`, `.__check`, `.atlas-chartink__menu-value`

### CI-09 · Inline error banner

- file: `ChartInk.svelte:521-526`
- kind: other
- markup: `div.atlas-chartink__error` > span + retry button
- states: only when `error && rows.length > 0`.
- a11y gaps: no `role="alert"` or live region, so a refresh failure is silent.
- css: `.atlas-chartink__error`

### CI-10 · Table state panel

- file: `ChartInkTable.svelte:198-206, 290-291`
- kind: empty-state
- markup: `div.atlas-chartink__state` or `--error` variant with a retry button
- states: no scan ("Add a ChartInk scan to get started."), loading ("Running the scan…"), error with no rows, and filtered-empty ("No halal stocks…" / "No matches…").
- a11y gaps: no status role or live region. The first-run empty state offers no Add-scan action. The filtered-empty state does not say the halal filter caused it.
- css: `.atlas-chartink__state`, `.atlas-chartink__state--error`, `.atlas-watchlist__empty-action`

### CI-11 · Table grid

- file: `ChartInkTable.svelte:208-213`
- kind: table
- markup: `div.atlas-chartink__table-scroll` > `div.atlas-chartink__table[style --atlas-chartink-columns --atlas-chartink-min-width]`
- a11y gaps: no `role="table"`. Inner rows have no table ancestor. The scroll container has no `tabindex`.
- css: `.atlas-chartink__table-scroll`, `.atlas-chartink__table`

### CI-12 · Column header row

- file: `ChartInkTable.svelte:214-287`
- kind: table-row
- markup: `div[role=row]` > grid lines + `span.atlas-chartink__column`
- states: sticky top.
- a11y gaps: `role=row` with no `role=table`. Children have **no** `role="columnheader"`. No `aria-sort`.
- css: `.atlas-chartink__columns`, `.atlas-chartink__column`

### CI-13 · Column grid lines

- file: `ChartInkTable.svelte:215-234`
- kind: other
- markup: `div[aria-hidden]` > grid line cells
- states: `.is-active` 2px accent line.
- css: `.atlas-chartink__grid-lines`, `.__grid-line-cell`, `.__grid-line`

### CI-14 · Column sort button

- file: `ChartInkTable.svelte:236-245, 265-273`
- kind: button
- markup: `button.atlas-chartink__column-sort` > label + arrow
- states: `.is-sorted`, `.is-right`, arrow text.
- a11y gaps: no `aria-sort` on a header. The arrow glyph is part of the button name. Truncated labels have no title.
- css: `.atlas-chartink__column-sort`, `.atlas-chartink__sort-arrow`

### CI-15 · Column resizer

- file: `ChartInkTable.svelte:246-256, 274-284`
- kind: other
- markup: `button[aria-label][title="Drag to resize"]`, empty
- interactions: pointer drag only. **No keydown.**
- a11y gaps: a focusable button with no keyboard action. No separator role or value attributes. 9px hit area.
- css: `.atlas-watchlist__column-resizer`

### CI-16 · Row

- file: `ChartInkRow.svelte:115-154`
- kind: table-row
- markup: `div.atlas-chartink__row-wrap` > `button.atlas-chartink__row[data-row-key][data-symbol][aria-current][title]` > symbol cell + value cells
- interactions: click, Enter, and Space select and set the chart symbol. Arrow keys via `navigateTableRows` move focus and select. Number keys 1–9 manage the bound watchlist.
- states: `.is-selected`, `aria-current`, hover, focus outline.
- a11y gaps: one button carries all cells, so there are no cell roles. The accessible name is a concatenation of numbers. Arrow keys silently change the chart symbol. The 1–9 shortcut is invisible.
- css: `.atlas-chartink__row-wrap`, `.atlas-chartink__row`, `.__symbol-cell`, `.__value`, `.is-positive`, `.is-negative`

### CI-17 · Row symbol cell

- file: `ChartInkRow.svelte:127-142`
- kind: other
- markup: logo or monogram + ticker + halal dot + earnings flag
- states: permanent monogram fallback per row.
- a11y gaps: the logo is `alt=""` and the monogram is `aria-hidden`, so the company name exists only in the row `title`.
- css: `.atlas-chartink__symbol-cell`, `.__logo`, `.__monogram`, `.__ticker`

### CI-18 · Numeric value cell

- file: `ChartInkRow.svelte:144-153`
- kind: other
- markup: `span.atlas-chartink__value[data-column]`
- states: positive and negative tone, em dash for empty, percent 2dp, volume compact `en-IN`.
- a11y gaps: no column header association. Sign is conveyed by color and text.
- css: `.atlas-chartink__value`

### CI-19 · Footer status bar

- file: `ChartInk.svelte:549-562`
- kind: stat
- markup: `footer.atlas-chartink__footer` > status + refresh count
- states: "Scanning…", "Refreshing…", "Refresh paused", "Refresh in Ns", "N stocks" or "N of M stocks".
- a11y gaps: the countdown updates every second with **no live region**. Pause is not exposed as a status.
- css: `.atlas-chartink__footer`, `.__refresh-count`

### CI-20 · Transient toast

- files: `ChartInk.svelte:490-499,597-599`; `Earnings.svelte:294-303,383-385`; `Ipo.svelte:254-261,439-441`
- kind: other
- markup: `div[role=status]` with `.atlas-chartink__toast` or `.atlas-earnings__toast`
- interactions: auto-dismiss after 3500ms.
- states: one message at a time. A new message clears the previous timer. No success or error variants.
- a11y gaps: no dismiss control, no pause on hover or focus. Long messages vanish in 3.5s. Consecutive actions overwrite each other. **IPO borrows the earnings class.**
- css: `.atlas-chartink__toast`, `.atlas-earnings__toast`

### CI-21 · Add ChartInk scan dialog

- file: `ChartInkAddScan.svelte:52-122`
- kind: dialog
- markup: `dialog.atlas-watchlist__dialog.is-compact[aria-label]` > form
- interactions: native `showModal()`. Name input focused. Enter submits. Escape is intercepted and closes. No backdrop close.
- states: saving disables inputs and dismiss controls. Label becomes "Checking scan…". Error paragraph.
- a11y gaps: the visible title is a span with no `aria-labelledby`. Error is not live. Note and error have no `aria-describedby`.
- css: `.atlas-watchlist__dialog`, `.is-compact`, `.__form`, `.__panel-header`, `.__panel-close`, `.atlas-chartink__dialog-note`

### CI-22 · Scan name field

- file: `ChartInkAddScan.svelte:76-87`
- kind: input
- markup: `label` > span + `input[type=text][maxlength=80]`
- a11y gaps: errors are dialog-level only. No `required`. No `aria-describedby`.
- css: `.atlas-watchlist__field`, `.__field-input`

### CI-23 · Scan URL field

- file: `ChartInkAddScan.svelte:89-99`
- kind: input
- markup: `input[type=url][spellcheck=false]`
- a11y gaps: no `aria-invalid` on the invalid field. No inline hint beyond the placeholder.
- css: `.atlas-watchlist__field`, `.__field-input`

### CI-24 · Dialog dismiss controls

- files: `ChartInkAddScan.svelte:64-72,110-112`; `ChartInkShortcutGroups.svelte:130-138,231-233`
- kind: button
- markup: close `×` with `aria-label`, and Cancel
- states: both disabled while saving.
- a11y gaps: close and Cancel are duplicated affordances with no consistent initial focus.
- css: `.atlas-watchlist__panel-close`, `.atlas-watchlist__button`

### CI-25 · Dialog primary actions

- files: `ChartInkAddScan.svelte:113-119`; `ChartInkShortcutGroups.svelte:234-236`
- kind: button
- markup: `button.atlas-watchlist__button.is-primary[type=submit]`
- states: disabled until valid, then only while saving. Labels swap to "Checking scan…" and "Saving…".
- a11y gaps: no `aria-busy`. A server error leaves the button enabled with no focus move.
- css: `.atlas-watchlist__button`, `.is-primary`

### CI-26 · Shortcut groups dialog

- file: `ChartInkShortcutGroups.svelte:118-239`
- kind: dialog
- markup: `dialog.atlas-watchlist__dialog.is-compact.atlas-chartink__groups-dialog[aria-label]` > form
- states: empty, no-host-watchlists warning, saving, error, local draft edits.
- a11y gaps: no `aria-labelledby`. Each group is a bare `section` with no heading or legend. Error is not live. **Add and remove controls stay active while saving.**
- css: `.atlas-chartink__groups-dialog`, `.atlas-chartink__groups-body`, `.__groups-empty`, `.__group-list`, `.__group`, `.__group-row`, `.__add-key`, `.__add-group`

### CI-27 · Shortcut group card

- file: `ChartInkShortcutGroups.svelte:160-214`
- kind: other
- markup: `section.atlas-chartink__group` > header + rows + add-key
- states: "No keys in this group." Add-key disabled when all 9 keys are used.
- a11y gaps: no `fieldset`/`legend`, no heading, no `aria-labelledby`. "Group N" is a plain span.
- css: `.atlas-chartink__group`, `.__group-header`, `.__group-empty`

### CI-28 · Remove shortcut group button

- file: `ChartInkShortcutGroups.svelte:164-172`
- kind: icon-button
- markup: `button.atlas-chartink__icon-button[aria-label][title]` with `×`
- a11y gaps: **not disabled while saving.** Destructive with no confirmation.
- css: `.atlas-chartink__icon-button`

### CI-29 · Shortcut key row

- file: `ChartInkShortcutGroups.svelte:179-202`
- kind: other
- markup: `div` > key label + select + remove button
- a11y gaps: no group semantics. The visible "Key N" label is not associated with the select.
- css: `.atlas-chartink__group-row`

### CI-30 · Shortcut key pill

- file: `ChartInkShortcutGroups.svelte:180`
- kind: badge
- markup: `span.atlas-chartink__key-label` with "Key N"
- a11y gaps: not a `<kbd>`, not a label for the select.
- css: `.atlas-chartink__key-label`

### CI-31 · Watchlist binding select

- file: `ChartInkShortcutGroups.svelte:181-192`
- kind: select
- markup: native `select.atlas-chartink__select` > options filtered to unused lists
- states: disabled when saving or no lists. Placeholder "Choose watchlist".
- a11y gaps: **no label association.** Disabled gives no explanation.
- css: `.atlas-chartink__select`

### CI-32 · Remove shortcut key button

- file: `ChartInkShortcutGroups.svelte:193-201`
- kind: icon-button
- markup: `button.atlas-chartink__icon-button[aria-label][title]` with `×`
- a11y gaps: **not disabled while saving.**
- css: `.atlas-chartink__icon-button`

### CI-33 · Add shortcut key button

- file: `ChartInkShortcutGroups.svelte:206-213`
- kind: button
- markup: `button.atlas-chartink__add-key` with "+ Add key"
- states: disabled when all 9 keys are used. Not disabled while saving.
- a11y gaps: no explanation for the disabled state.
- css: `.atlas-chartink__add-key`

### CI-34 · Add shortcut group button

- file: `ChartInkShortcutGroups.svelte:154-156, 218-224`
- kind: button
- markup: two variants, one in the empty state and one in the list footer
- states: always enabled, including while saving.
- a11y gaps: **the same action has two different visual styles.**
- css: `.atlas-watchlist__button`, `.atlas-chartink__add-group`

### CI-35 · Empty shortcut groups state

- file: `ChartInkShortcutGroups.svelte:151-157`
- kind: empty-state
- markup: `div.atlas-chartink__groups-empty` > text + button
- a11y gaps: no status role. No explanation of what a group does beyond the note.
- css: `.atlas-chartink__groups-empty`

### CI-36 · Missing watchlist warning

- file: `ChartInkShortcutGroups.svelte:147-149`
- kind: other
- markup: `p.atlas-watchlist__panel-error`
- a11y gaps: **an informational message styled as an error.** No status role.
- css: `.atlas-watchlist__panel-error`

### CI-37 · List-name dialog (shared with Watchlist)

- file: `WatchlistCreateList.svelte:51-103`, invoked at `ChartInk.svelte:569-576`
- kind: dialog
- See WL-45 and WL-48. Adds a "Rename scan" heading with a prefilled value.
- a11y gaps: visible title is a span, no `aria-labelledby`. Error not live.

### CI-38 · Confirm delete dialog (shared with Watchlist)

- file: `WatchlistConfirm.svelte:46-83`, invoked at `ChartInk.svelte:578-585`
- kind: dialog
- See WL-45 and WL-52. Delete submits, Cancel and close are disabled while busy.
- a11y gaps: message is not tied with `aria-describedby`. Focus lands on the close button, not Cancel.

### CI-39 · Symbol color ribbon trigger (shared)

- files: `SymbolColorRibbon.svelte:164-177`, `ColorRibbon.svelte:13-25`
- kind: icon-button
- See WL-66. Right-click opens the palette. There is no keyboard path to it.
- a11y gaps: `busy` silently ignores clicks. Escape closes without returning focus.

### CI-40 · Symbol color palette (shared)

- file: `SymbolColorRibbon.svelte:179-211`
- kind: popover
- See WL-67 and WL-69.
- a11y gaps: no initial focus, no arrow keys, no trap. All 8 swatches are tab stops. **No disabled state while busy.**

### CI-41 · Earnings flag (shared)

- file: `EarningsFlag.svelte:14-31`, used at `ChartInkRow.svelte:141`
- kind: badge
- See WL-33.
- a11y gaps: keyboard users cannot reveal the hover-only tooltip. Inactive state is `visibility:hidden` and `aria-hidden`.

### CI-42 · Halal status dot (shared)

- file: `HalalStatusDot.svelte:17-23`, used at `ChartInkRow.svelte:140` and `EarningsRow.svelte:160`
- kind: status-dot
- See WL-32.
- a11y gaps: **in ChartInk the label describes earnings, not halal**, while the color still means halal. Color-only, hover-only, 5px.

---

## Earnings (`EA-*`)

### EA-01 · Page shell

- file: `src/core/pages/earnings/Earnings.svelte:310-386`
- kind: page-shell
- markup: `div.atlas-page.atlas-earnings[data-layout]` > header + filter + table + status
- interactions: document `pointerdown` closes the overflow menu. Escape closes the menu, otherwise clears the focused filter. Chart symbol subscription. `ResizeObserver` sets layout.
- states: `data-layout="full|compact|tiny"` **does** change CSS columns. `stale` is never rendered.
- a11y gaps: plain div shell. The stale-cache flag is invisible. No heading or landmark.
- css: `.atlas-page.atlas-earnings`, `[data-layout]`

### EA-02 · Title

- file: `EarningsHeader.svelte:88`
- kind: header
- markup: `span.atlas-earnings__title`
- a11y gaps: not a heading. The page has no heading at all.
- css: `.atlas-earnings__title`

### EA-03 · Refresh button

- file: `EarningsHeader.svelte:91-118`
- kind: icon-button
- markup: `button[aria-label="Refresh earnings"][title]` > SVG
- states: `.is-spinning`, disabled while loading. Title has the update time.
- a11y gaps: no `aria-busy`. A refresh failure is visible only when there are zero rows.
- css: `.atlas-watchlist__header-action`, `.atlas-earnings__refresh`, `.is-spinning`

### EA-04 · Overflow trigger

- file: `EarningsHeader.svelte:121-137`
- kind: icon-button
- markup: `button[aria-haspopup=menu][aria-expanded][aria-controls][aria-label]`
- css: `.atlas-watchlist__overflow-button`, `.atlas-watchlist__overflow`

### EA-05 · Overflow menu

- file: `EarningsHeader.svelte:139-181`
- kind: menu
- markup: `div[role=menu]` > Expand all, Collapse all, divider, labels and values
- interactions: focuses the first item. **Arrow keys, Home, End, Escape, and Tab all work.** This is the most complete hand-rolled menu in the codebase.
- states: no disabled items. Source and Updated values.
- a11y gaps: no wrap-around, no typeahead. Plain spans inside `role=menu`. Expand and Collapse call `onCloseMenu(true)` and then focus the trigger again, so focus moves twice.
- css: `.atlas-watchlist__overflow-menu`, `.__menu-item`, `.__overflow-item`, `.atlas-earnings__menu-value`

### EA-06 · Filter input

- file: `Earnings.svelte:327-348`
- kind: input
- markup: `div.atlas-earnings__filter` > icon + `input[type=text][aria-label="Filter earnings"]`
- interactions: filters on symbol and company, case-insensitive, no debounce. Escape clears when focused and non-empty.
- states: filter active forces every section open. No results shows the table empty state.
- a11y gaps: `type="text"` instead of `search`. No search landmark. **No `aria-controls` or live result count.** Escape-to-clear is undocumented.
- css: `.atlas-earnings__filter`, `.__filter-icon`, `.__filter-input`

### EA-07 · Clear filter button

- file: `Earnings.svelte:349-367`
- kind: icon-button
- markup: `button[aria-label="Clear earnings filter"][title]` > SVG
- interactions: clears and returns focus to the input.
- states: only when the query is non-empty.
- a11y gaps: appears and disappears with no announcement. 22px target. Duplicated by the empty-state action.
- css: `.atlas-earnings__filter-clear`

### EA-08 · Column header row

- file: `EarningsTable.svelte:60-71`
- kind: table-row
- markup: `div[role=row]` > `span[role=columnheader]` × 3
- states: Chg% column hidden at `tiny` via CSS. No sorting.
- a11y gaps: rows and headers with **no `role="table"`**. The hidden column is removed visually only.
- css: `.atlas-watchlist__columns`, `.atlas-earnings__columns`, `.atlas-watchlist__column`

### EA-09 · Section disclosure header

- file: `EarningsSection.svelte:13-35`
- kind: button
- markup: `div.atlas-watchlist__section-wrap` > `button[aria-expanded][aria-controls="atlas-earnings-rows"]` > chevron + title + count
- states: past and future sections start collapsed. Today, Yesterday, and Tomorrow start expanded. A filter forces expansion.
- a11y gaps: **every section points `aria-controls` at the same container.** Not a heading. Collapsed state is only chevron rotation.
- css: `.atlas-watchlist__section`, `.atlas-earnings__section`, `.__section-title`

### EA-10 · Section count badge

- file: `EarningsSection.svelte:33`
- kind: badge
- markup: `span.atlas-earnings__section-count`
- a11y gaps: becomes a bare number in the button name ("12") with no unit.
- css: `.atlas-earnings__section-count`

### EA-11 · Row

- file: `EarningsRow.svelte:128-186`
- kind: table-row
- markup: `div.atlas-watchlist__row-wrap` > `button.atlas-watchlist__row.atlas-earnings__row[data-event-key][data-trading-symbol][aria-current][aria-label][title]`
- interactions: click, Enter, and Space select. Arrow keys via `navigateTableRows`.
- states: `.is-selected`, `aria-current`, loading quote shows "—".
- a11y gaps: **the explicit `aria-label` replaces all descendants, so the change percent is never announced.** No cell roles. `title` duplicates the label. Arrow keys also change the chart.
- css: `.atlas-watchlist__row-wrap`, `.atlas-earnings__row`, `.__ticker`, `.__change`

### EA-12 · Row symbol cell

- file: `EarningsRow.svelte:145-161`
- kind: other
- markup: logo or monogram + ticker + halal dot
- a11y gaps: `alt=""` and `aria-hidden` monogram. Company name exists only in the row label.
- css: `.atlas-watchlist__symbol-cell`, `.atlas-earnings__ticker`

### EA-13 · Change percent cell

- file: `EarningsRow.svelte:163-169`
- kind: stat
- markup: `span.atlas-watchlist__quote.atlas-earnings__change`
- states: signed percent or em dash, tone from the live quote.
- a11y gaps: **excluded from the row label.** Live updates are not announced.
- css: `.atlas-watchlist__quote`, `.atlas-earnings__change`

### EA-14 · Filing status cell

- file: `EarningsRow.svelte:171-185`
- kind: badge
- markup: `span.atlas-earnings__status.is-announced` > optional check + text
- states: announced shows a check and the IST time. Scheduled shows "Scheduled".
- a11y gaps: no status role. Difference between a time and "Scheduled" reaches AT only through the row label.
- css: `.atlas-earnings__status`, `.is-announced`

### EA-15 · Table state panel

- file: `EarningsTable.svelte:78-95`
- kind: empty-state
- markup: `div.atlas-watchlist__state` or `.is-empty` with an action
- states: "Loading earnings…", error with "Try again", "No earnings scheduled.", "No companies match that filter." with "Clear filter".
- a11y gaps: no live region. The error state does not preserve filter context.
- css: `.atlas-watchlist__state`, `.is-empty`

---

## IPO (`IP-*`)

### IP-01 · Page shell

- file: `src/core/pages/ipo/Ipo.svelte:264-442`
- kind: page-shell
- markup: `div.atlas-page.atlas-ipo` > header + table + footer + dialogs + status
- interactions: document `pointerdown` closes the columns menu. Escape closes it and refocuses the trigger. Auto-refreshes when idle.
- states: **no `ResizeObserver`, no `data-layout`.** No `fetchedAt` shown. **An error with cached rows is invisible.**
- a11y gaps: plain div shell. No freshness indicator. No compact layout. Toast reuses the earnings class.
- css: `.atlas-page.atlas-ipo`, `.atlas-ipo__header`

### IP-02 · Title

- file: `Ipo.svelte:266`
- kind: header
- markup: `span.atlas-ipo__title`
- a11y gaps: not a heading.
- css: `.atlas-ipo__title`

### IP-03 · Range segmented control

- file: `Ipo.svelte:268-281`
- kind: segmented-control
- markup: `div[role=group][aria-label="IPO listing range"]` > `button[aria-pressed][disabled]`
- interactions: click and native keys. **No ArrowLeft/Right.**
- states: `.is-active`, `aria-pressed`, disabled while loading. Labels `3D 7D 15D 1M 3M 6M 1Y`.
- a11y gaps: toggle buttons instead of a radio group. No arrow keys. 9px text. The whole control is blocked for the duration of the request.
- css: `.atlas-ipo__ranges`, `.atlas-ipo__range`

### IP-04 · Refresh button

- file: `Ipo.svelte:283-310`
- kind: icon-button
- markup: `button[aria-label="Refresh IPOs"][title]`
- states: `.is-spinning`, disabled while loading.
- a11y gaps: no `aria-busy`. A failed refresh with cached rows is silent.
- css: `.atlas-watchlist__header-action`, `.atlas-ipo__refresh`

### IP-05 · Columns trigger

- file: `Ipo.svelte:312-328`
- kind: icon-button
- markup: `button[aria-haspopup=menu][aria-expanded][aria-controls][aria-label="IPO columns"]`
- a11y gaps: **focus stays on the trigger when the menu opens.**
- css: `.atlas-ipo__columns-button`, `.atlas-watchlist__overflow`

### IP-06 · Columns menu

- file: `Ipo.svelte:330-362`
- kind: menu
- markup: `div[role=menu]` > label span + `menuitemcheckbox` items
- interactions: click toggles visibility. Escape closes and refocuses. Outside pointerdown closes.
- a11y gaps: **no arrow keys and no initial focus.** Plain span inside `role=menu`. Toggling gives no live feedback.
- css: `.atlas-watchlist__overflow-menu`, `.__menu-label`, `.__check`

### IP-07 · Column header row

- file: `IpoTable.svelte:175-221`
- kind: table-row
- markup: `div.atlas-watchlist__columns.atlas-ipo__columns` > `span.atlas-watchlist__column` — **no ARIA roles at all**
- a11y gaps: no row, columnheader, or table roles. No `aria-sort`.
- css: `.atlas-watchlist__columns`, `.atlas-ipo__columns`

### IP-08 · Column sort button

- file: `IpoTable.svelte:177-185, 200-208`
- kind: button
- markup: `button.atlas-watchlist__column-sort` > label + arrow
- states: `.is-sorted`, `.is-right`.
- a11y gaps: no `aria-sort`. The arrow is part of the name.
- css: `.atlas-watchlist__column-sort`, `.atlas-ipo__sort-arrow`

### IP-09 · Column resizer

- file: `IpoTable.svelte:187-194, 210-217`
- kind: other
- markup: `button[aria-label][title="Drag to resize"]`
- interactions: pointer drag. **ArrowLeft and ArrowRight nudge by 8px and persist.** This is the only resizer with a keyboard path.
- a11y gaps: no separator role or value attributes. Width changes are not announced. 9px hit area.
- css: `.atlas-watchlist__column-resizer`

### IP-10 · Table body

- file: `IpoTable.svelte:223-249`
- kind: table
- markup: `div.atlas-watchlist__rows.atlas-ipo__rows[aria-label="Listed IPOs"]`
- a11y gaps: **`aria-label` on a div with no role is ignored.** No table role. Not focusable.
- css: `.atlas-watchlist__rows`, `.atlas-ipo__rows`

### IP-11 · Table state panel

- file: `IpoTable.svelte:224-236`
- kind: empty-state
- markup: `div.atlas-watchlist__state` or `.is-empty` with an action
- states: "Loading IPOs…", error with "Try again", "No listed IPOs in this range."
- a11y gaps: no live region. **An error is shown only when there are zero rows.** The empty state does not repeat the selected range.
- css: `.atlas-watchlist__state`, `.is-empty`

### IP-12 · Row

- file: `IpoRow.svelte:111-176`
- kind: table-row
- markup: ribbon or placeholder + `button.atlas-watchlist__row.atlas-ipo__row[data-row-key][aria-current][title][oncontextmenu]`
- interactions: click, Enter, and Space select. Arrow keys navigate. **Right click opens the watchlist context menu.**
- states: `.is-selected`, `aria-current`, lazy `hostSymbol` resolution.
- a11y gaps: **the context menu is pointer-only.** No Shift+F10 or Menu key, no `aria-haspopup`. No cell roles. Name is a concatenation of values.
- css: `.atlas-watchlist__row-wrap`, `.atlas-ipo__row`, `.__ribbon-placeholder`

### IP-13 · Row symbol cell

- file: `IpoRow.svelte:129-132`
- kind: other
- markup: monogram + name
- states: **no logo lookup at all.**
- a11y gaps: monogram is hidden. Name is only in the row title. IPO rows never show a logo, unlike ChartInk and Earnings.
- css: `.atlas-watchlist__symbol-cell`, `.__monogram`, `.__name`

### IP-14 · Listed age cell

- file: `IpoRow.svelte:133-135`
- kind: stat
- markup: `span.atlas-ipo__listed[title="Listed <date>"]`
- states: "Today" or "Nd".
- a11y gaps: the exact date is only in the hover title. "Nd" is unexplained.
- css: `.atlas-ipo__listed`

### IP-15 · Quote cells

- file: `IpoRow.svelte:136-175`
- kind: stat
- markup: quote spans and `span.atlas-ipo__issue`
- states: per-column visibility, em dash for null, tone classes, explanatory titles.
- a11y gaps: **units (₹, crore) and reference prices exist only in `title`.** No header association.
- css: `.atlas-watchlist__quote`, `.atlas-ipo__issue`

### IP-16 · Footer status bar

- file: `Ipo.svelte:381-387`
- kind: stat
- markup: `footer.atlas-ipo__footer` > span
- states: "Loading…" or "N IPO(s)".
- a11y gaps: no live region. The count uses all rows, not visible rows. No update time.
- css: `.atlas-ipo__footer`

---

## Shared with Watchlist (`XS-*`)

These are the same components used by the IPO page. They are counted once in the
master index. See the Watchlist file for the full block.

| ID    | Element                          | Watchlist reference |
| ----- | -------------------------------- | ------------------- |
| XS-01 | Symbol context menu              | WL-37               |
| XS-02 | Context menu flag swatches       | WL-39               |
| XS-03 | Add-to-watchlist submenu trigger | WL-41               |
| XS-04 | Watchlist flyout checklist       | WL-42, WL-43        |
| XS-05 | Add symbol dialog                | WL-45               |
| XS-06 | Add symbol search field          | WL-53               |
| XS-07 | Search result row                | WL-57               |
| XS-08 | Search result action buttons     | WL-58, WL-59, WL-60 |
| XS-09 | Add symbol dialog empty state    | WL-61               |
| XS-10 | Add section dialog               | WL-45               |

---

## Duplication

| Pattern                                                                                                  | Where                                                                                                                                          |
| -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Menu behavior reimplemented per surface: outside listener, Escape, optional first focus, optional arrows | `ChartInkHeader.svelte`, `EarningsHeader.svelte`, `Earnings.svelte`, `Ipo.svelte`, `SymbolColorRibbon.svelte`, `WatchlistContextMenu.svelte`   |
| Column layout, sort, and resizer logic                                                                   | `ChartInkTable.svelte`, `IpoTable.svelte`. **ChartInk lacks the keyboard branch that IPO has.**                                                |
| Row keyboard navigation built on `navigateTableRows`                                                     | `ChartInkTable.svelte`, `EarningsTable.svelte`, `IpoTable.svelte`                                                                              |
| Toast timer and absolute status div, three copies                                                        | `ChartInk.svelte`, `Earnings.svelte`, `Ipo.svelte`. IPO borrows the earnings class.                                                            |
| Loading, error, and empty blocks with different prefixes                                                 | `ChartInkTable.svelte`, `EarningsTable.svelte`, `IpoTable.svelte`                                                                              |
| Dialog chrome re-created in six components                                                               | `ChartInkAddScan`, `ChartInkShortcutGroups`, `WatchlistCreateList`, `WatchlistConfirm`, `WatchlistAddSection`, `WatchlistAddSymbol`            |
| Icon-button variants multiplied                                                                          | `.header-action`, `.panel-close`, `.result-add`, `.result-delete`, `.result-focus`, `.atlas-chartink__icon-button`, `.atlas-chartink__add-key` |
| Logo and monogram avatar fallback                                                                        | `ChartInkRow.svelte`, `EarningsRow.svelte`, `IpoRow.svelte`, `WatchlistAddSymbol.svelte`                                                       |
| Number formatting and tone helpers                                                                       | `ChartInkRow.svelte`, `EarningsRow.svelte`, `IpoRow.svelte`                                                                                    |
| Color swatch grids                                                                                       | `SymbolColorRibbon.svelte`, `WatchlistContextMenu.svelte`                                                                                      |
| Lazy symbol resolution with `IntersectionObserver`                                                       | `ChartInkRow.svelte`, `IpoRow.svelte`                                                                                                          |
| Row CSS in both the watchlist and chartink blocks                                                        | `ui.css` `.atlas-watchlist__row*` and `.atlas-chartink__row*`                                                                                  |
| Refresh icon, SVG, and spin animation per feature                                                        | `ChartInkHeader.svelte`, `EarningsHeader.svelte`, `Ipo.svelte`                                                                                 |
| Two menu container variants with the same behavior                                                       | `.atlas-watchlist__menu` and `.atlas-watchlist__overflow-menu`                                                                                 |

## Counts

- Distinct elements: **83** (73 feature-specific + 10 shared with Watchlist)
- Zero keyboard support: **1** interactive control (CI-15, the ChartInk column resizer). Display-only cells are excluded.
- Only one menu in the whole group has full keyboard support: EA-05.
- Only one resizer has any keyboard support: IP-09.
