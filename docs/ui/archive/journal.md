# Inventory — Journal

Status: **complete for this group.** 92 elements. Master index:
[../inventory.md](../inventory.md).

Scope correction: `src/core/pages/journal/` has **8** Svelte files, not 10. The
other files are `columns.ts`, `format.ts`, `settings.ts`, and two tests.

Two facts that change the plan:

- `navigateTableRows` is **not imported** in Journal. Its only consumers are
  Watchlist, Earnings, IPO, and ChartInk. Journal tables have no arrow-key row
  navigation.
- `ui.css` defines about 15 journal classes that no markup uses: `__title`,
  `__subtitle`, `__actions`, `__filter*`, `__symbol-toggle`, `__chevron`,
  `__select`, `__cell--account`, `__result*`, `__exchange`, `__symbol-field`.

---

## Page and chrome (`JR-01`–`JR-20`)

### JR-01 · Page shell

- file: `Journal.svelte:549-1164`
- kind: page-shell
- markup: `div.atlas-page.atlas-journal`
- interactions: `ResizeObserver` sets `tiny | compact | full`. Document `pointerdown` closes the overflow, execution, and columns menus. `atlas:backup:restored` triggers a refresh.
- states: `loading | ready | error`, tab `trades | executions`, busy refresh.
- a11y gaps: no landmark, no page heading, no skip target. **Div-based dialogs are siblings inside the shell, so background content is never inert.**
- css: `.atlas-page`, `.atlas-journal`

### JR-02 · Header

- file: `Journal.svelte:550-837`
- kind: header
- markup: `header.atlas-journal__header` > switcher + actions + `nav.atlas-journal__tabs`
- a11y gaps: header has no accessible name. The view tabs sit inside the action cluster instead of a separate region.
- css: `.atlas-journal__header`

### JR-03 · Switcher trigger

- file: `Journal.svelte:551-560`
- kind: button
- markup: `button.atlas-journal__switcher-button[aria-expanded]` > name + caret
- interactions: click and native keys toggle.
- states: `aria-expanded`. Caret always points down.
- a11y gaps: no `aria-haspopup`, no `aria-controls`. **Escape does not close.** The outside-click handler ignores `switcherOpen`.
- css: `.atlas-journal__switcher`, `.__switcher-button`, `.__name`, `.__switcher-caret`

### JR-04 · Switcher menu

- file: `Journal.svelte:562-575`
- kind: menu
- markup: `div[role=menu]` > `button.atlas-journal__switcher-item` **with no `role=menuitem`**
- interactions: click and native keys switch. Tab moves through items.
- states: `.is-active` on the current journal.
- a11y gaps: **no arrow keys, no Escape, no typeahead.** Focus does not move in. The active item has no `aria-current` or `aria-checked`. **No click-outside close.**
- css: `.atlas-journal__switcher-menu`, `.__switcher-item`

### JR-05 · Disclosure caret

- file: `Journal.svelte:559, 704-708, 753-757`
- kind: other
- markup: `span[aria-hidden]` switcher caret and submenu caret
- states: submenu caret rotates with `is-open`. The switcher caret has no open state.
- css: `.atlas-journal__switcher-caret`, `.__submenu-caret`

### JR-06 · Header action icon buttons

- file: `Journal.svelte:578-642`
- kind: icon-button
- markup: three `button.atlas-watchlist__header-action` with wallet, plus, and ellipsis icons. The ellipsis has `aria-haspopup` and `aria-expanded`.
- a11y gaps: the ellipsis has no `aria-controls`. Capital ledger is duplicated in the overflow menu.
- css: `.atlas-watchlist__header-action`, `.atlas-watchlist__overflow-button`

### JR-07 · Overflow menu

- file: `Journal.svelte:644-816`
- kind: menu
- markup: `div[role=menu][aria-label="Journal actions"]` > menuitems, dividers, and submenu groups
- interactions: click and native keys. Tab across items. Document `pointerdown` closes.
- a11y gaps: **no arrow keys, no Escape, no typeahead, no focus move on open.** Dividers are divs. "Select trades" leaves the menu open while "Privacy mode" closes it.
- css: `.atlas-watchlist__menu*`, `.atlas-watchlist__overflow*`

### JR-08 · Overflow menu item

- file: `Journal.svelte:651-814`
- kind: menu
- markup: `button[role=menuitem|menuitemcheckbox]` > title, optional value, caret, check SVG
- states: `aria-checked` for Select trades and Privacy. Symbol column disabled.
- a11y gaps: **a literal "✓ " text prefix duplicates `aria-checked` and joins the accessible name** ("checkmark Select trades"). Close-on-activate is inconsistent.
- css: `.atlas-watchlist__menu-item`, `.__menu-title`, `.atlas-journal__submenu-value`

### JR-09 · Submenu disclosure

- file: `Journal.svelte:690-789`
- kind: menu
- markup: `button[role=menuitem][aria-haspopup=menu][aria-expanded]` > panel `div[role=group]` > `menuitemradio|menuitemcheckbox`
- interactions: click and native keys toggle inline. Opening one closes the other.
- a11y gaps: `aria-haspopup="menu"` but the panel is `role=group`. **No arrow keys, no Escape, no focus transfer.** The disabled symbol item is skipped in tab order.
- css: `.atlas-journal__submenu*`, `.atlas-watchlist__check`

### JR-10 · Menu check indicator

- file: `Journal.svelte:724-733, 775-784, 801, 813`
- kind: other
- markup: `svg.atlas-watchlist__check[aria-hidden]`, or a text "✓ " prefix
- a11y gaps: the two variants expose state differently.
- css: `.atlas-watchlist__check`

### JR-11 · View tabs

- file: `Journal.svelte:818-835`
- kind: tabs
- markup: `nav[aria-label="Journal views"]` > two `button.atlas-journal__tab` with `is-active`
- a11y gaps: **no `tablist`, `tab`, `tabpanel`, or `aria-selected`.** Active state is visual only. No arrow keys.
- css: `.atlas-journal__tabs`, `.__tab`

### JR-12 · Chart notice banner

- file: `Journal.svelte:839-841`
- kind: other
- markup: `div.atlas-journal__notice`
- states: only when `chartNote` is set.
- a11y gaps: no status role, so "No active chart to mark" is never announced.
- css: `.atlas-journal__notice`

### JR-13 · State block

- files: `Journal.svelte:843-851`, `JournalTrades.svelte:253-259`, `JournalExecutions.svelte:94-109`
- kind: empty-state
- markup: `div.atlas-watchlist__state` or `.is-empty` > text + action
- states: loading, error with "Try again", empty with "Add a trade" or "Add an account".
- a11y gaps: no `role=alert` on errors, no status role or `aria-busy` on loading. Retry is not associated with the error.
- css: `.atlas-watchlist__state`, `.atlas-watchlist__empty-action`

### JR-14 · Period preset tablist

- file: `Journal.svelte:853-867`
- kind: tabs
- markup: `div[role=tablist][aria-label="Period"]` > `button[role=tab][aria-selected]` for 1W…All
- interactions: click and native keys apply immediately and persist.
- states: `.is-active`, `aria-selected`. A custom period is not represented.
- a11y gaps: **no `aria-controls` or tabpanel. All seven tabs are tab stops. No arrow keys.** Activation triggers a network refresh with no busy indication.
- css: `.atlas-journal__periodbar`, `.__periods`, `.__period`

### JR-15 · Custom range trigger

- file: `Journal.svelte:870-900`
- kind: button
- markup: `button.atlas-journal__range[aria-expanded]` > calendar icon + "Range" or "Custom"
- states: `.is-active` when custom. The applied range exists only in `title`.
- a11y gaps: no `aria-haspopup`, no `aria-controls`. **No Escape. Outside click does not close.** The range is unreachable for keyboard users.
- css: `.atlas-journal__range`

### JR-16 · Custom range popover

- file: `Journal.svelte:903-941`
- kind: popover
- markup: `div[role=group][aria-label]` > two `input[type=datetime-local]` + Clear/Cancel/Apply + `p[role=alert]`
- interactions: native inputs and buttons. No form, so Enter does nothing.
- states: `customError` for missing or reversed dates. Drafts survive Cancel.
- a11y gaps: `role=group` instead of a dialog or popover. **No focus move on open, no Escape, no outside dismissal.** The error is not tied to either input.
- css: `.atlas-journal__custom-range`, `.__custom-actions`, `.__dialog-error`

### JR-17 · Performance stat grid

- file: `Journal.svelte:943-1083`
- kind: stat
- markup: `div.atlas-journal__performance` > three `div.atlas-journal__stat`, one `button.atlas-journal__stat.is-primary`, one `div`, plus the note strip
- interactions: only the capital card and CTA are interactive.
- states: capital vs no capital, privacy masking, tone, open-position pluralization, `—` fallbacks.
- a11y gaps: not a list or region, no heading. **Value changes on period change are not announced.** Reading order follows the CSS grid.
- css: `.atlas-journal__performance`, `.__stat*`

### JR-18 · Stat card

- file: `Journal.svelte:945-1023, 1070-1081`
- kind: stat
- markup: `div.atlas-journal__stat` > head (label + badge), `span.__stat-value[data-tone]`, `span.__stat-sub`
- states: `is-primary`, `is-empty`, `is-drawdown`, tone, privacy.
- a11y gaps: badge meanings exist only in `title`. The win-rate card omits the head element, so its structure differs from the others.
- css: `.atlas-journal__stat*`

### JR-19 · Stat percentage badge

- file: `Journal.svelte:948-954, 972-978`
- kind: badge
- markup: `span.atlas-journal__stat-badge[data-tone][title]`
- a11y gaps: the explanation ("Gross P&L over starting capital") is `title`-only and not focusable.
- css: `.atlas-journal__stat-badge`

### JR-20 · Performance note strip and privacy toggle

- file: `Journal.svelte:1025-1068`
- kind: other
- markup: `div.__performance-note` > three spans + `button.__privacy-toggle[aria-pressed][aria-label][title]`
- interactions: toggle by click and native keys.
- states: privacy on/off with icon and label swap. XIRR and unrealised show `—` when null.
- a11y gaps: the name flips between "Show" and "Hide" while also using `aria-pressed`, so it mixes action and state. The strip is not live.
- css: `.atlas-journal__performance-note`, `.__privacy-toggle`

---

## Trades table (`JR-21`–`JR-37`)

### JR-21 · Bulk selection bar

- file: `JournalTrades.svelte:179-212`
- kind: toolbar
- markup: `div.atlas-journal__bulk` > count, Merge, Split, Clear; error as `--error` variant
- states: visible when a selection exists. Merge needs 2, Split needs exactly 1. Both disabled while working.
- a11y gaps: no toolbar or status role. **The selected count is not announced.** The error banner is not live. Disabled reasons are hidden.
- css: `.atlas-journal__bulk*`, `.__bulk-action`

### JR-22 · Trade table

- file: `JournalTrades.svelte:214-563`
- kind: table
- markup: `div.atlas-journal__table` > head `div[role=row]` + `div.atlas-journal__rows[aria-label][data-busy]`
- states: `is-full`, `is-compact`, `is-tiny`, busy.
- a11y gaps: **no `role=table`, `grid`, or `rowgroup`.** Rows and headers exist without a table ancestor. **`aria-label` on an unroled div is ignored.** No `aria-busy`.
- css: `.atlas-journal__table`, `.__table-head`, `.__rows[data-busy]`

### JR-23 · Column header

- file: `JournalTrades.svelte:220-250`
- kind: button
- markup: sortable `button.atlas-journal__column[role=columnheader]` > label + arrow; static `span[role=columnheader][title]`
- a11y gaps: **`role=columnheader` on a `<button>` overrides button semantics.** No `aria-sort`. Static headers explain "not sortable yet" only through hover `title`.
- css: `.atlas-journal__column`, `.__sort-arrow`

### JR-24 · Sort arrow

- file: `JournalTrades.svelte:233-237`
- kind: other
- markup: `span[aria-hidden]` with "↓" or "↑"
- a11y gaps: direction is visual only.
- css: `.atlas-journal__sort-arrow`

### JR-25 · Trade row

- file: `JournalTrades.svelte:261-367`
- kind: table-row
- markup: `div.atlas-journal__row.is-clickable[role=row][tabindex=0]` > cells, nested checkbox and symbol button
- interactions: click toggles expansion. Enter and Space toggle with `preventDefault`. **No arrow navigation.**
- states: one expanded row at a time. Privacy `***`. Open duration shows "open".
- a11y gaps: no `role=cell` children. **No `aria-expanded` or `aria-controls`.** Nested controls bubble to the row, so **Space on the checkbox is cancelled by the row handler** — keyboard selection is unreliable.
- css: `.atlas-journal__row`, `.__cell*`, `.__open`

### JR-26 · Symbol avatar

- file: `JournalTrades.svelte:291-303`
- kind: other
- markup: `img[alt=""]` or `span[aria-hidden]` monogram
- states: logo, failed, monogram.
- css: `.atlas-watchlist__logo`, `.atlas-watchlist__monogram`

### JR-27 · Symbol chart button

- file: `JournalTrades.svelte:304-315`
- kind: button
- markup: `button.atlas-journal__symbol-button[title="Mark on chart"]` > ticker
- interactions: click and native keys. Stops propagation. Expands the row if collapsed.
- a11y gaps: the name is only the ticker and the action is `title`-only. **Enter on the button bubbles to the row keydown and can also toggle expansion.**
- css: `.atlas-journal__symbol-button`, `.__symbol`

### JR-28 · Expanded trade details

- file: `JournalTrades.svelte:369-511`
- kind: other
- markup: `div.atlas-journal__details` after the row
- states: only for the expanded row. Legs render as a table in full layout and as cards otherwise.
- a11y gaps: **no region role, no heading, no `aria-controls` from the row.** Expansion is not announced.
- css: `.atlas-journal__details`, `.__detail-group`, `.__detail-title`

### JR-29 · Legs summary

- file: `JournalTrades.svelte:371-392`
- kind: stat
- markup: `div.atlas-journal__legs-summary` > spans with `strong` values
- states: metrics present or absent, privacy, tone on ROC.
- a11y gaps: no definition list.
- css: `.atlas-journal__legs-summary`

### JR-30 · Order legs table

- file: `JournalTrades.svelte:400-447`
- kind: table
- markup: `div[role=table][aria-label]` > head row with eight `span[role=columnheader]` + rows
- states: full layout only. **The header renders even when there are no legs.**
- a11y gaps: no `rowgroup`. **Data cells are plain spans with no `role=cell`.** No row or column counts.
- css: `.atlas-journal__order-legs`, `.__order-legs-head`

### JR-31 · Order leg row

- file: `JournalTrades.svelte:417-446`
- kind: table-row
- markup: `div[role=row][tabindex=0][title="Mark this order leg on the chart"]` > eight spans
- interactions: click and native keys focus fills on the chart. No arrow keys.
- states: hover, focus-visible, null order ID shows "—" with "Manual entry".
- a11y gaps: **a focusable clickable row with no button or link role and no name.** Cells lack `role=cell`.
- css: `.atlas-journal__order-leg-row`, `.__order-side`, `.__order-id`

### JR-32 · Order leg card

- file: `JournalTrades.svelte:449-479`
- kind: button
- markup: `button.atlas-journal__order-leg-card[title]` > divs
- states: compact and tiny layouts only.
- a11y gaps: **block `div`s inside a button** is invalid. The name is a concatenation of numbers.
- css: `.atlas-journal__order-leg-cards`, `.__order-leg-card`

### JR-33 · Notes block

- file: `JournalTrades.svelte:483-488`
- kind: other
- markup: `div.__detail-group` > title span + notes span
- a11y gaps: no paragraph semantics. Long notes cannot be expanded.
- css: `.__detail-group`, `.__detail-notes`

### JR-34 · Tag chips

- file: `JournalTrades.svelte:490-496`
- kind: badge
- markup: `span.atlas-journal__tags` > `span.atlas-journal__tag`
- a11y gaps: no list semantics.
- css: `.atlas-journal__tags`, `.atlas-journal__tag`

### JR-35 · Details footer

- file: `JournalTrades.svelte:498-509`
- kind: button
- markup: `div.__details-actions` > R value + `button.atlas-journal__link` Edit
- a11y gaps: the R value is unlabelled text.
- css: `.atlas-journal__details-actions`, `.__details-muted`

### JR-36 · Split trade dialog

- file: `JournalTrades.svelte:516-562`
- kind: dialog
- markup: `div[role=presentation]` > `div[role=dialog][aria-modal=true]` > head with h2 + body with split list
- interactions: buttons and checkboxes. Close via ×.
- states: Split disabled with no fills selected. `working` disables.
- a11y gaps: **no accessible name, no focus trap, no initial focus, no focus restore, background not inert, no Escape.** **Errors render in the bulk bar behind the modal.**
- css: `.atlas-journal__overlay`, `.__dialog*`, `.__split-list`

### JR-37 · Split fill row

- file: `JournalTrades.svelte:531-545`
- kind: checkbox
- markup: `label.__split-row` > checkbox + side + "qty × price"
- a11y gaps: the label is "Buy 10 × 100.5" with no symbol, order, or date. No fieldset or select-all.
- css: `.__split-list`, `.__split-row`

---

## Shared dialog and form primitives (`JR-38`–`JR-55`)

### JR-38 · Modal overlay

- files: `JournalTrades.svelte:517-561`, `TradeEditor.svelte:160-166`, `ImportDialog.svelte:118-124`, `AccountDialog.svelte:52-58`, `CapitalDialog.svelte:206-484`
- kind: other
- markup: `div[role=presentation]`; click-outside only in three of five
- a11y gaps: **`role=presentation` on a click target. Background not inert. Scroll not locked.** Two dialogs have no dismissal at all.
- css: `.atlas-journal__overlay`

### JR-39 · Modal dialog shell

- files: same five files
- kind: dialog
- markup: `div[role=dialog][aria-modal=true]`
- a11y gaps: **no focus trap, no initial focus, no focus restore, background not inert.** TradeEditor and Split have no accessible name. Escape works in only three of five.
- css: `.atlas-journal__dialog`, `.__editor`, `.atlas-capital`

### JR-40 · Dialog header and close

- files: same five files
- kind: header
- markup: `header` > `h2` + `button[aria-label="Close"]` with `×`
- a11y gaps: the h2 is not referenced by `aria-labelledby` except in Capital.
- css: `.atlas-journal__dialog-head`, `.__dialog-title`, `.__dialog-close`

### JR-41 · Form field wrapper

- files: `TradeEditor.svelte`, `CapitalDialog.svelte`, `ImportDialog.svelte`, `AccountDialog.svelte`, `JournalCreateDialog.svelte`
- kind: form-field
- markup: `label.atlas-journal__field` > label span + control + hint; `div.atlas-journal__field` for Symbol and Direction
- a11y gaps: **Symbol and Direction use a div plus a sibling span, so their labels are not associated.** Hints are not `aria-describedby`. No `aria-invalid`.
- css: `.atlas-journal__field`, `.__field-label`, `.__field-row`, `.__field-hint`

### JR-42 · Field hint

- kind: other
- markup: `span.atlas-journal__field-hint`
- a11y gaps: not linked to its control.
- css: `.atlas-journal__field-hint`

### JR-43 · Error alert

- files: `Journal.svelte`, `TradeEditor.svelte`, `CapitalDialog.svelte`, `ImportDialog.svelte`, `AccountDialog.svelte`, `JournalExecutions.svelte`
- kind: other
- markup: `p.atlas-journal__dialog-error[role=alert]`
- a11y gaps: `role=alert` is correct, but **no field association**, so the message is unlocated. Two alerts can coexist.
- css: `.atlas-journal__dialog-error`

### JR-44 · Inline advisory and status

- files: `TradeEditor.svelte:325-327`, `CapitalDialog.svelte:401-403`
- kind: other
- markup: `p.atlas-journal__dialog-warning` and `p.atlas-capital__notice[role=status]`
- a11y gaps: **the stop-side warning has no role or live region**, so flipping to an invalid stop side is silent.
- css: `.atlas-journal__dialog-warning`, `.atlas-capital__notice`

### JR-45 · Native select

- files: `TradeEditor.svelte`, `CapitalDialog.svelte`, `ImportDialog.svelte`, `AccountDialog.svelte`
- kind: select
- markup: `select.atlas-journal__input` > options
- a11y gaps: the fill-side select has **no visible label**. No `aria-invalid`.
- css: `.atlas-journal__input`

### JR-46 · Text input

- files: `TradeEditor.svelte`, `CapitalDialog.svelte`, `AccountDialog.svelte`, `JournalCreateDialog.svelte`
- kind: input
- markup: `input[type=text]`
- states: `required`, `maxlength=80`, disabled while saving.
- a11y gaps: no `aria-invalid` or `aria-describedby`.
- css: `.atlas-journal__input`, `.atlas-watchlist__field-input`

### JR-47 · Number input

- files: `TradeEditor.svelte`, `CapitalDialog.svelte`
- kind: input
- markup: `input[type=number][step=any]` and `input.__mini`
- states: `required`, `min=0`, negatives allowed where needed.
- a11y gaps: fill qty and price have `aria-label` but **no visible label or column header**.
- css: `.atlas-journal__input`, `.__mini`

### JR-48 · Date and datetime input

- files: `Journal.svelte`, `TradeEditor.svelte`, `CapitalDialog.svelte`
- kind: input
- markup: `input[type=datetime-local|date]`, `input.__mini--time`
- states: `min`/`max` constraints, `required`.
- a11y gaps: the fill time has only `aria-label`. **IST conversion is invisible.** Invalid input is silently dropped.
- css: `.atlas-journal__input`, `.__mini--time`

### JR-49 · Textarea

- file: `TradeEditor.svelte:315-323`
- kind: textarea
- markup: `textarea[rows=3]`
- css: `.atlas-journal__textarea`

### JR-50 · Checkbox

- file: `JournalTrades.svelte:279-289, 533-540`
- kind: checkbox
- markup: `input.__row-check[aria-label="Select trade"]` and a bare checkbox in the split row
- a11y gaps: **every row checkbox has the same name** "Select trade", with no ticker or date. Row Space is intercepted.
- css: `.atlas-journal__row-check`, `.__split-row`

### JR-51 · Native title tooltip

- files: `Journal.svelte` (10), `JournalTrades.svelte` (6), `JournalExecutions.svelte` (2), `TradeEditor.svelte` (1)
- kind: tooltip
- markup: bare `title` attributes. **20 instances.**
- a11y gaps: **hover only. Never shown on focus or touch.** No `aria-describedby`.
- css: none (user agent)

### JR-52 · Primary button

- files: seven journal files
- kind: button
- markup: `button.atlas-journal__primary` or `button.atlas-watchlist__button.is-primary`
- states: disabled, busy label "Saving…", "Working…", "Adding…", "Creating…".
- a11y gaps: busy state is only a label change and `disabled`. No `aria-busy`.
- css: `.atlas-journal__primary`, `.atlas-watchlist__button.is-primary`

### JR-53 · Link and text button

- files: seven journal files
- kind: button
- markup: `button.atlas-journal__link`
- a11y gaps: **destructive "Delete"/"Remove" uses the same low-emphasis style as Cancel.**
- css: `.atlas-journal__link`, `.atlas-capital__delete`

### JR-54 · Danger button

- files: `TradeEditor.svelte:335-342`, `JournalExecutions.svelte:125-132`
- kind: button
- markup: `button.atlas-journal__danger`
- a11y gaps: **activating Delete replaces the focused button, so focus drops to `<body>`** and is not moved to the confirm button. No Escape to cancel.
- css: `.atlas-journal__danger`

### JR-55 · Icon button

- files: eight journal files
- kind: icon-button
- markup: `button` with `svg[aria-hidden]` or a `×` glyph
- a11y gaps: all are labelled. The overflow trigger lacks `aria-controls`.
- css: `.atlas-watchlist__header-action`, `.__dialog-close`, `.__fill-remove`, `.__privacy-toggle`, `.atlas-watchlist__panel-close`

---

## Trade editor and symbol picker (`JR-56`–`JR-66`)

### JR-56 · Symbol pick button

- file: `TradeEditor.svelte:183-188`
- kind: button
- markup: `button.atlas-journal__symbol-pick` > value + exchange
- states: empty shows "Search symbol".
- a11y gaps: no `aria-haspopup="dialog"`, no `aria-expanded`. The visible "Symbol" label is not linked, so the name is only the ticker.
- css: `.atlas-journal__symbol-pick*`

### JR-57 · Direction segmented control

- file: `TradeEditor.svelte:193-208`
- kind: segmented-control
- markup: `div.atlas-journal__segmented` > two buttons with `is-active`; label span outside
- a11y gaps: **no radiogroup, radio, or `aria-pressed`.** Active state is visual only. No arrow keys. The label is unassociated.
- css: `.atlas-journal__segmented button`

### JR-58 · Execution fill row

- file: `TradeEditor.svelte:213-266`
- kind: other
- markup: `div.__fill-row` > side select, quantity, price, datetime, remove
- a11y gaps: **no visible column labels** for the row. No fieldset per execution. No per-row error state.
- css: `.atlas-journal__fills`, `.__fill-row`, `.__mini`, `.__mini--time`, `.__fill-remove`

### JR-59 · Add execution button

- file: `TradeEditor.svelte:267-269`
- kind: button
- markup: `button.atlas-journal__add-fill`
- a11y gaps: no `aria-controls`. The added row is not announced.
- css: `.atlas-journal__add-fill`

### JR-60 · Symbol search dialog

- file: `src/core/components/symbol-search/SymbolSearchDialog.svelte:165-290`
- kind: dialog
- markup: native `dialog.atlas-watchlist__dialog` via `showModal()`
- interactions: native focus trap and top layer. Input focused on mount. Escape via `oncancel`. Enter picks from the input.
- states: searching, results, empty, error. 250ms debounce. 30-result cap.
- a11y gaps: **no accessible name** (the title is a plain span). Input and results lack combobox and listbox semantics.
- css: `.atlas-watchlist__dialog*`

### JR-61 · Symbol search field

- file: `SymbolSearchDialog.svelte:181-209`
- kind: combobox
- markup: `form` > icon + `input[type=search][aria-label="Search symbols"]`
- a11y gaps: **no combobox role, `aria-expanded`, `aria-controls`, `aria-autocomplete`, or `aria-activedescendant`.** The highlighted result is never announced.
- css: `.atlas-watchlist__dialog-search`

### JR-62 · Symbol search result row

- file: `SymbolSearchDialog.svelte:223-263`
- kind: listbox
- markup: `div[aria-selected][data-result-key]` with `is-selected` and `is-pickable`
- interactions: click picks. `mouseenter` moves the active index. Not focusable.
- a11y gaps: **a clickable div with no option or listbox role. `aria-selected` on a non-option is invalid.** Not in tab order.
- css: `.atlas-watchlist__result-*`

### JR-63 · Result avatar

- file: `SymbolSearchDialog.svelte:236-247`
- kind: other
- markup: `span.__result-avatar` > image or initial
- css: `.atlas-watchlist__result-avatar`

### JR-64 · Result action button

- file: `TradeEditor.svelte:377-397`
- kind: icon-button
- markup: `button.atlas-watchlist__result-add[aria-label="Use this symbol"]`
- a11y gaps: nested inside a clickable row.
- css: `.atlas-watchlist__result-add`

### JR-65 · Search column strip

- file: `SymbolSearchDialog.svelte:211-214`
- kind: other
- markup: `div.__dialog-columns` > "Symbol" and "Description"
- a11y gaps: decorative headers with no relationship to rows.
- css: `.atlas-watchlist__dialog-columns`

### JR-66 · Search results state

- file: `SymbolSearchDialog.svelte:216-288`
- kind: empty-state
- markup: error and searching messages; empty state with a ghost SVG
- a11y gaps: **no status or alert role.** "Searching…" and errors are silent.
- css: `.atlas-watchlist__dialog-message`, `.__dialog-empty`, `.__dialog-ghost`

---

## Capital ledger (`JR-67`–`JR-74`)

### JR-67 · Capital summary cards

- file: `CapitalDialog.svelte:265-302`
- kind: stat
- markup: `div.atlas-capital__cards` > five cards, last `.is-primary`
- states: privacy `***`, tone, primary current equity.
- a11y gaps: not a list or region. Values are not live after updates.
- css: `.atlas-capital__cards`, `.__card*`

### JR-68 · Capital NAV strip

- file: `CapitalDialog.svelte:304-319`
- kind: stat
- markup: `div.atlas-capital__nav` > spans with tone
- css: `.atlas-capital__nav`

### JR-69 · Capital entry form

- file: `CapitalDialog.svelte:322-424`
- kind: other
- markup: `form.atlas-capital__form` > h3 + grid (type, amount, date, account) + notes + error/notice + actions
- interactions: native form. Enter submits.
- states: initial balance only when empty. Amount label, placeholder, and hint change by type.
- a11y gaps: the alert is not tied to the offending field. No `aria-invalid`. No `aria-busy`.
- css: `.atlas-capital__form`, `.__form-title`, `.__grid`

### JR-70 · Ledger history

- file: `CapitalDialog.svelte:426-481`
- kind: table
- markup: `div.atlas-capital__history` > head + entries + empty paragraph
- a11y gaps: no list or table semantics. The count is not live. **No column headers.**
- css: `.atlas-capital__history*`

### JR-71 · Capital entry row

- file: `CapitalDialog.svelte:442-477`
- kind: table-row
- markup: `div.atlas-capital__entry` > badge + amount + meta (date, account, notes, delete)
- a11y gaps: no row or cell semantics. Date and account are unlabelled spans.
- css: `.atlas-capital__entry*`

### JR-72 · Event type badge

- file: `CapitalDialog.svelte:444-446`
- kind: badge
- markup: `span.atlas-capital__badge[data-kind]`
- states: initial, deposit, withdrawal, charges, loss.
- css: `.atlas-capital__badge`

### JR-73 · Delete entry button

- file: `CapitalDialog.svelte:464-475`
- kind: button
- markup: `button.atlas-journal__link.atlas-capital__delete` with label "Delete" then "Confirm delete"; `onblur` disarms
- interactions: first activation arms, second deletes, blur cancels.
- a11y gaps: better than the other confirms because focus stays. Blur cancellation can surprise keyboard users. No Escape.
- css: `.atlas-capital__delete`

### JR-74 · Account-required panel

- file: `CapitalDialog.svelte:411-424`
- kind: empty-state
- markup: `div.atlas-capital__account-needed` > h3 + note + Add account
- css: `.atlas-capital__account-needed`

---

## Tradebook import (`JR-75`–`JR-79`)

### JR-75 · File input

- file: `ImportDialog.svelte:181-189`
- kind: input
- markup: `label.atlas-journal__field` > adapter name + `input[type=file][accept=".csv"]`
- states: **enabled while busy.** Account change clears parsed data but not the native input's displayed value. No drag and drop.
- a11y gaps: parse errors are global.
- css: `.atlas-journal__file`

### JR-76 · Import preview

- file: `ImportDialog.svelte:203-222`
- kind: stat
- markup: `div.atlas-journal__preview` > totals + error list
- a11y gaps: not a live region. The truncated error list has no "and N more".
- css: `.atlas-journal__preview*`

### JR-77 · Import success panel

- file: `ImportDialog.svelte:138-147`
- kind: other
- markup: note + Done
- states: replaces the form after commit. Cannot import another file without closing.
- a11y gaps: the state swap is not focused or announced.
- css: `.atlas-journal__dialog-body`, `.__dialog-note`

### JR-78 · No-account import panel

- file: `ImportDialog.svelte:148-159`
- kind: empty-state
- markup: note + Cancel + Add account
- css: `.atlas-journal__dialog-*`

### JR-79 · No-adapter note

- file: `ImportDialog.svelte:190-197`
- kind: other
- markup: `p.atlas-journal__dialog-note`
- css: `.atlas-journal__dialog-note`

---

## Account and journal dialogs (`JR-80`–`JR-81`)

### JR-80 · New account dialog

- file: `AccountDialog.svelte:52-134`
- kind: dialog
- markup: overlay > `div[role=dialog][aria-modal][aria-label="New broker account"]` > header + form
- interactions: click-outside close, Escape, native submit.
- a11y gaps: no focus trap, no initial focus, no focus restore. Errors are not field-linked.
- css: `.atlas-journal__dialog*`, `.__field*`, `.__input`

### JR-81 · New journal dialog

- file: `JournalCreateDialog.svelte:47-99`
- kind: dialog
- markup: native `dialog.atlas-watchlist__dialog.is-compact[aria-label="New journal"]`
- interactions: `showModal()`, input focused, Enter submits, Escape blocked while saving.
- a11y gaps: the panel error has no `role=alert`. Otherwise native semantics are good.
- css: `.atlas-watchlist__dialog`, `.__panel-*`, `.__form*`

---

## Executions view (`JR-82`–`JR-92`)

### JR-82 · Executions view shell

- file: `JournalExecutions.svelte:93-229`
- kind: page-shell
- markup: `div.atlas-journal__executions` > state blocks, account sections, actions, imports
- states: loading, error, empty, ready. Re-keyed by journal and refresh counter.
- a11y gaps: no page heading. Account names are spans, not headings.
- css: `.atlas-journal__executions`

### JR-83 · Account section

- file: `JournalExecutions.svelte:115-200`
- kind: other
- markup: `section.atlas-journal__account` > header + rows or empty text
- a11y gaps: **the section has no accessible name or heading.**
- css: `.atlas-journal__account*`

### JR-84 · Account header

- file: `JournalExecutions.svelte:117-153`
- kind: header
- markup: `header` > name + count + Remove link or confirm group
- a11y gaps: **the account name is not a heading.** The destructive action is low-emphasis.
- css: `.__account-head`, `.__account-name`, `.__account-count`, `.__confirm`

### JR-85 · Remove account confirm

- file: `JournalExecutions.svelte:123-140`
- kind: button
- markup: `span.__confirm` > danger button + Cancel link
- a11y gaps: **the focused Remove button is replaced by two buttons, so focus drops.** No focus move to Confirm. No Escape.
- css: `.__confirm`, `.atlas-journal__danger`

### JR-86 · Execution row

- file: `JournalExecutions.svelte:159-196`
- kind: table-row
- markup: `div.atlas-journal__execution[title]` > five spans
- a11y gaps: no row or cell semantics. **The broker trade ID is hover-only.** Rows are not focusable.
- css: `.atlas-journal__execution*`

### JR-87 · Execution side label

- file: `JournalExecutions.svelte:163-165, 188-190`
- kind: badge
- markup: `span[data-side]` with "Buy" or "Sell"
- css: `.atlas-journal__execution-side`

### JR-88 · Empty fills text

- file: `JournalExecutions.svelte:155-156`
- kind: empty-state
- markup: `span` with "No fills yet."
- css: `.atlas-journal__execution-empty`

### JR-89 · Executions action links

- file: `JournalExecutions.svelte:202-209`
- kind: button
- markup: `div.__execution-actions` > Add account + Import tradebook
- a11y gaps: no group semantics.
- css: `.atlas-journal__execution-actions`

### JR-90 · Imports history

- file: `JournalExecutions.svelte:212-228`
- kind: table
- markup: `section.atlas-journal__imports` > `h2` + rows
- a11y gaps: **rows are not a list or table and have no column headers.**
- css: `.atlas-journal__imports`, `.__imports-title`

### JR-91 · Import record row

- file: `JournalExecutions.svelte:216-225`
- kind: table-row
- markup: `div.__import-row` > file, time, counts, errors
- a11y gaps: no cell semantics. "new/dup" are ambiguous. **There is no way to inspect the errors.**
- css: `.__import-file`, `.__import-time`, `.__import-count`

### JR-92 · Import errors badge

- file: `JournalExecutions.svelte:222-224`
- kind: badge
- markup: `span.__import-errors` with "N errors"
- a11y gaps: the count is not actionable and the error rows are unreachable.
- css: `.atlas-journal__import-errors`

---

## Duplication

| Pattern                                                                                               | Where                                                                            |
| ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Modal overlay, shell, and header, while two dialogs in the same feature already use native `<dialog>` | `JournalTrades`, `TradeEditor`, `ImportDialog`, `AccountDialog`, `CapitalDialog` |
| Two-step destructive confirm                                                                          | `TradeEditor`, `CapitalDialog`, `JournalExecutions`                              |
| Async and empty state block                                                                           | `Journal`, `JournalTrades`, `JournalExecutions`, `SymbolSearchDialog`            |
| Side label markup                                                                                     | `JournalTrades` (three places), `JournalExecutions`                              |
| CSS-grid table header and row                                                                         | `JournalTrades` (trades and order legs)                                          |
| Menu item anatomy                                                                                     | `Journal` overflow and both submenus                                             |
| Dialog close `×`                                                                                      | seven files                                                                      |
| Field wrapper                                                                                         | five files                                                                       |
| Wallet SVG path                                                                                       | `Journal` header and `CapitalDialog` header                                      |
| Check SVG path                                                                                        | `Journal` submenus and `TradeEditor` result action                               |
| Account `<select>` with the same label format                                                         | `CapitalDialog`, `ImportDialog`                                                  |
| Error paragraph with `role=alert`                                                                     | six files                                                                        |
| IST conversion at every datetime control                                                              | four files                                                                       |

## Counts

- Distinct elements: **92**
- Zero keyboard support: **38** (37 display-only blocks plus the hover-only `title` system). No focusable control is wholly unreachable, but the menus, tabs, segmented control, and result rows are only partly keyboard-complete.
- Menus with full keyboard support: **0 of 4**.
- Tables with a valid ARIA model: **1 of 5** (only the order legs table declares `role=table`, and it is incomplete).
