# Inventory — Indicators, Backup, shell, atoms

Status: **complete for this group.** Elements are numbered `IN-*` (Indicators),
`BK-*` (Backup), `SH-*` (shell), `AT-*` (atoms). The master index is
[../inventory.md](../inventory.md).

---

## Indicators (`IN-*`)

### IN-01 · Page shell — Indicators.svelte

- file: `src/core/pages/indicators/Indicators.svelte:406-413`
- kind: page-shell
- markup: `<div class="atlas-page atlas-indicators" role="group" aria-label="Indicators">`
- interactions: `keydown`/`keypress`/`keyup` handlers (`stopKeys`, 374-377) stop propagation into the host chart so symbol-search keys never see editor keys; Escape closes the script menu. No focus target.
- states: single state. `overflow:hidden`, `padding:0` (overrides `.atlas-page` 16px), `display:flex; column`.
- a11y gaps: `role="group"` is a containment label, but the group has no heading and no list of regions. `svelte-ignore a11y_no_noninteractive_element_interactions` acknowledges keyboard handlers on a non-interactive div.
- css: `.atlas-page`, `.atlas-indicators`
- reinvented: a split-pane editor frame (header, toolbar, editor, status bar).

### IN-02 · "Pine JS" header bar

- file: `Indicators.svelte:414-433`
- kind: header
- markup: `<div class="atlas-pine-header">` with `<span class="atlas-pine-header-title">Pine JS</span>`
- interactions: none. The only child is the New-script button.
- states: static, 30px, `justify-content: space-between`.
- a11y gaps: title is a `<span>`, not a heading.
- css: `.atlas-pine-header`, `.atlas-pine-header-title`
- reinvented: panel header.

### IN-03 · New-script icon button

- file: `Indicators.svelte:416-432`
- kind: icon-button
- markup: `<button class="atlas-pine-header-button" type="button" title="New script">` + inline SVG
- interactions: click → `newScript()`. Keyboard only through native activation. No focus-visible style.
- states: default, `:hover`. Never disabled, even with zero scripts or a dirty draft.
- a11y gaps: `title` is the only name; no `aria-label`. No focus ring in 2240-2558.
- css: `.atlas-pine-header-button`
- reinvented: icon button with tooltip.

### IN-04 · Script title row

- file: `Indicators.svelte:435-652`
- kind: toolbar
- markup: `<div class="atlas-pine-title-row" bind:this={menuRoot}>`
- interactions: none itself. Acts as the menu's outside-click boundary (389-395).
- states: `position:relative; z-index:2`, bottom border.
- a11y gaps: none (container).
- css: `.atlas-pine-title-row`
- reinvented: dropdown anchor context.

### IN-05 · Pine logo mark

- file: `Indicators.svelte:436-448`
- kind: other
- markup: `<span class="atlas-pine-logo" aria-hidden="true">` + 18×18 SVG
- interactions: none.
- states: static, muted.
- a11y gaps: none (correctly hidden).
- css: `.atlas-pine-logo`
- reinvented: decorative slot.

### IN-06 · Script title button (menu trigger)

- file: `Indicators.svelte:479-493`
- kind: button
- markup: `<button class="atlas-pine-title" type="button" title="Script menu">` + `.atlas-pine-title-text` + chevron
- interactions: click → `toggleMenu`. Native Enter/Space only.
- states: `activeScript?.name ?? "No script"`; `:hover` accent. No open state. No `aria-expanded`.
- a11y gaps: `aria-haspopup="menu"` and `aria-expanded` missing although it opens `role="menu"`. No `aria-controls`.
- css: `.atlas-pine-title`, `.atlas-pine-title-text`, `.atlas-pine-chevron`
- reinvented: menu trigger.

### IN-07 · Unsaved-script name input

- file: `Indicators.svelte:451-458`
- kind: input
- markup: `<input class="atlas-pine-title-input" value placeholder="Name" spellcheck="false" oninput>` (no `type`)
- interactions: typing → `onName()` (marks dirty). Auto-focused and `select()`ed after `newScript()` (266-268). Once `script.saved` is true, `onName` returns early, so edits silently stop applying. Enter does nothing.
- states: only rendered while `activeScript && !activeScript.saved`. `:focus` draws an inset accent underline. No error state, no max length.
- a11y gaps: no label, no `aria-label`, placeholder-only name. No `aria-invalid` for the duplicate-name error reported in the status bar.
- css: `.atlas-pine-title-input`
- reinvented: inline rename field plus form field labelling.

### IN-08 · Draft chevron menu button

- file: `Indicators.svelte:459-477`
- kind: icon-button
- markup: `<button class="atlas-pine-chevron-button" type="button" title="Script menu">` + chevron
- interactions: click → `toggleMenu`. No focus-visible style.
- states: only in the unsaved branch. It replaces IN-06, so the same action has two different controls.
- a11y gaps: `title` only. No `aria-expanded` or `aria-haspopup`.
- css: `.atlas-pine-chevron-button`, `.atlas-pine-chevron`
- reinvented: icon-only trigger of the same menu.

### IN-09 · Reload-chart play button

- file: `Indicators.svelte:496-506`
- kind: icon-button
- markup: `<button class="atlas-pine-play" title="Reload chart" disabled={!activeScript}>` + play triangle
- interactions: click → `reload()` → full page reload.
- states: disabled (`opacity:.45`), hover. A bare triangle with no text.
- a11y gaps: `title` only. No `aria-label`. Disabled state has no explanation.
- css: `.atlas-pine-play`
- reinvented: run/apply action.

### IN-10 · Save button

- file: `Indicators.svelte:507-526`
- kind: button
- markup: `<button class="atlas-pine-save" disabled={!activeScript}>` + cloud SVG + `Save`
- interactions: click → `save()`. `Mod-s` from the editor keymap (181-189) calls the same function. Both reload the page.
- states: disabled when no script. Enabled even when clean. No saving or success state. The "Saved — reloading chart…" status is never painted because reload happens synchronously.
- a11y gaps: no `aria-busy`, no focus ring. Failures land in a span with no live region.
- css: `.atlas-pine-save`
- reinvented: async primary action with dirty and loading states.

### IN-11 · Script menu

- file: `Indicators.svelte:528-651`
- kind: menu
- markup: `<div class="atlas-pine-menu" role="menu">`, absolutely positioned, `top: calc(100% + 4px)`, `max-height:320px`
- interactions: opens on click. Closes on item click, outside `pointerdown` (389-395), and Escape (page root). **No arrow keys, no Home/End, no typeahead, no focus move on open, no focus return on close.**
- states: closed (not rendered) / open. No `aria-expanded` on either trigger. No `aria-labelledby`.
- a11y gaps: `role="menu"` without the keyboard contract. Tab walks every item. Keyboard users can close but not select.
- css: `.atlas-pine-menu`
- reinvented: full dropdown-menu primitive.

### IN-12 · Menu action item

- file: `Indicators.svelte:531-551, 576-594, 598-615`
- kind: button
- markup: `<button class="atlas-pine-menu-item" role="menuitem">` for Save, Delete, New
- interactions: click runs the action and closes. Native keys only.
- states: `:hover` and `.active` share `--atlas-hover`. Delete has no danger styling. Save is duplicated in the toolbar.
- a11y gaps: three actions share one visual weight. Delete has no destructive cue. Delete uses `window.confirm`.
- css: `.atlas-pine-menu-item`, `.atlas-pine-menu-name`
- reinvented: menu item with icon, label, and shortcut slot.

### IN-13 · "Enabled" checkbox menu item

- file: `Indicators.svelte:552-575`
- kind: checkbox
- markup: `<button role="menuitemcheckbox" aria-checked={activeScript.enabled}>` + `.atlas-pine-check`
- interactions: click toggles, closes, marks dirty.
- states: checked / unchecked. No disabled.
- a11y gaps: not reachable by arrow keys. Toggling needs a later Save, which is not signalled.
- css: `.atlas-pine-menu-item`, `.atlas-pine-check`
- reinvented: menu checkbox item.

### IN-14 · Script list item

- file: `Indicators.svelte:620-645`
- kind: menu
- markup: `<button role="menuitem" class:active>` + check + name
- interactions: click → `selectScript`, closes.
- states: `.active` for current. Unsaved draft gets a literal ` *` suffix.
- a11y gaps: the `*` is not exposed. No `aria-checked` or `aria-current`.
- css: `.atlas-pine-menu-item`, `.atlas-pine-check`, `.atlas-pine-menu-name`
- reinvented: single-select listbox item.

### IN-15 · Menu separator

- file: `Indicators.svelte:595, 617`
- kind: other
- markup: `<div class="atlas-pine-menu-separator">`
- a11y gaps: no `role="separator"`.
- css: `.atlas-pine-menu-separator`

### IN-16 · Menu section label

- file: `Indicators.svelte:618`
- kind: other
- markup: `<div class="atlas-pine-menu-label">Scripts</div>`
- states: 9px uppercase.
- a11y gaps: stray text inside `role="menu"`. Not linked to the group.
- css: `.atlas-pine-menu-label`

### IN-17 · Menu empty state

- file: `Indicators.svelte:647-649`
- kind: empty-state
- markup: `<div class="atlas-pine-menu-empty">No scripts</div>`
- a11y gaps: no action, no role.
- css: `.atlas-pine-menu-empty`

### IN-18 · Shortcut hint

- file: `Indicators.svelte:550`
- kind: other
- markup: `<span class="atlas-pine-shortcut">⌘S</span>`
- states: hard-codes the macOS glyph although the binding is `Mod-s`.
- a11y gaps: read literally as "⌘ S". No `aria-keyshortcuts`.
- css: `.atlas-pine-shortcut`

### IN-19 · Check slot

- file: `Indicators.svelte:559-573, 628-642`
- kind: other
- markup: `<span class="atlas-pine-check">` + 13×13 check SVG
- states: filled / empty.
- css: `.atlas-pine-check`

### IN-20 · Code editor

- file: `Indicators.svelte:654` host, editor 379-401, theme 41-95, highlighting 19-39
- kind: code-editor
- markup: `<div class="atlas-indicators-editor">` → CodeMirror `EditorView`
- interactions: full CodeMirror keymap plus `Mod-s`. Selection updates feed the cursor readout. `syncing` guard swaps state on script switch (201-207).
- states: empty, dirty, saved. No read-only, no diagnostics, no loading.
- a11y gaps: host div has no role or label. With no script, typing is silently swallowed.
- css: `.atlas-indicators-editor`, `.cm-*` via `EditorView.theme`
- note: the only `!important` in the codebase is here, at line 89, to beat CodeMirror's inline default.

### IN-21 · Status bar

- file: `Indicators.svelte:656-660`
- kind: other
- markup: `<div class="atlas-pine-statusbar">` with three spans
- states: 26px footer, top border.
- a11y gaps: not a landmark, no live region.
- css: `.atlas-pine-statusbar`, `.atlas-pine-status`, `.atlas-pine-cursor`, `.atlas-pine-mode`
- reinvented: status bar. Duplicated as ChartInk, Watchlist, and IPO footers.

### IN-22 · Status message

- file: `Indicators.svelte:657`
- kind: stat
- markup: `<span class="atlas-pine-status">{status}</span>`
- states: ten strings, errors and info visually identical.
- a11y gaps: no `role="status"`. Every validation and save error is silent.
- css: `.atlas-pine-status`

### IN-23 · Cursor readout

- file: `Indicators.svelte:658`
- kind: stat
- markup: `<span class="atlas-pine-cursor">Line N, Col N</span>`
- css: `.atlas-pine-cursor`

### IN-24 · Language badge

- file: `Indicators.svelte:659`
- kind: badge
- markup: `<span class="atlas-pine-mode">Pine JS</span>`
- states: constant. The language selector is not wired.
- css: `.atlas-pine-mode`

---

## Backup (`BK-*`)

### BK-01 · Page shell

- file: `src/core/pages/backup/Backup.svelte:184-395`
- kind: page-shell
- markup: `<div class="atlas-page atlas-backup">`
- interactions: scroll only. No key handling. Escape never dismisses the three inline confirms.
- states: four branches — loading, disconnected, connected, plus the always-rendered local-file section.
- a11y gaps: no role, no label, no heading. Typing bubbles into the host chart.
- css: `.atlas-page`, `.atlas-backup__body`. There is no `.atlas-backup` rule at all.
- reinvented: page shell with a scroll-owning body.

### BK-02 · Header

- file: `Backup.svelte:185-187`
- kind: header
- markup: `<header class="atlas-watchlist__header"><span class="atlas-backup__title">Backup</span></header>`
- states: 44px, bottom border.
- a11y gaps: heading text is a `<span>`. It borrows the watchlist class, so a watchlist rename breaks Backup, ChartInk, and IPO.
- css: `.atlas-watchlist__header` (borrowed), `.atlas-backup__title`

### BK-03 · Status and description note

- file: `Backup.svelte:191, 193-196, 386`
- kind: other
- markup: `<p class="atlas-backup__note">`
- states: "Loading…", the Drive explainer, and transient success lines.
- a11y gaps: success has no `role="status"`. "Loading…" has no `aria-busy`.
- css: `.atlas-backup__note`

### BK-04 · Connect Google Drive button

- file: `Backup.svelte:197-204`
- kind: button
- markup: `<button class="atlas-backup__button" disabled={busy !== "idle"}>`
- states: idle, disabled while busy, label swaps to "Connecting…".
- a11y gaps: no hover style, no focus-visible rule anywhere in the backup block.
- css: `.atlas-backup__button`
- reinvented: `.atlas-button` already exists with hover, active, and focus-visible. Backup re-implements it and loses focus.

### BK-05 · Status summary rows

- file: `Backup.svelte:206-223`
- kind: stat
- markup: `<div class="atlas-backup__rows">` with three label/value rows
- states: Status, Last backup, Next due. Raw enum shown un-humanized.
- a11y gaps: no `<dl>`. Values are unlabelled spans. No tabular numerals, so numbers jitter.
- css: `.atlas-backup__rows`, `.atlas-backup__row`

### BK-06 · Action row

- file: `Backup.svelte:225-246`
- kind: toolbar
- markup: `<div class="atlas-backup__actions">`
- a11y gaps: no group role. Puts the primary action beside a destructive Disconnect with no separation.
- css: `.atlas-backup__actions`

### BK-07 · Back up now button

- file: `Backup.svelte:226-233`
- kind: button
- markup: `<button class="atlas-backup__button" disabled={busy !== "idle"}>`
- states: label "Backing up…" only for `busy === "backup"`. Errors appear far below.
- a11y gaps: no focus-visible, no `aria-busy`.
- css: `.atlas-backup__button`

### BK-08 · Disconnect link button

- file: `Backup.svelte:234-245`
- kind: button
- markup: `<button class="atlas-backup__link">Disconnect</button>`
- states: disabled while busy. No confirmation.
- a11y gaps: looks like a link, is a button, has no underline, hover, or focus ring. Destructive but styled as incidental text.
- css: `.atlas-backup__link`
- reinvented: `.atlas-button--ghost`, which already has hover and focus.

### BK-09 · Schedule segmented control

- file: `Backup.svelte:248-266`
- kind: segmented-control
- markup: `<div class="atlas-backup__schedule"><span>Schedule</span><button class="atlas-backup__chip">Daily</button><button>Manual</button></div>`
- interactions: click each chip. No arrow keys.
- states: `is-active` accent. No disabled state. No hover.
- a11y gaps: no `role="radiogroup"`, no `aria-checked`, no `aria-pressed`. The "Schedule" text is a bare span. Selection is purely visual.
- css: `.atlas-backup__schedule`, `.atlas-backup__chip`
- reinvented: segmented control. Hand-rolled four times in this codebase.

### BK-10 · Section heading

- file: `Backup.svelte:268, 314, 344`
- kind: other
- markup: `<div class="atlas-backup__section">Backups</div>`, also "Danger" and "Local file"
- states: 9px uppercase.
- a11y gaps: not a heading. Heading navigation finds nothing.
- css: `.atlas-backup__section`

### BK-11 · Backups list

- file: `Backup.svelte:272-311`
- kind: other
- markup: `<div class="atlas-backup__list">` with `{#each}`
- a11y gaps: not a `<ul>` or `role="list"`. No count or position.
- css: `.atlas-backup__list`

### BK-12 · Backup entry row

- file: `Backup.svelte:274-287`
- kind: table-row
- markup: `<div class="atlas-backup__entry">` + entry-main + meta
- states: inert row. No hover, no selected, no newest marker.
- a11y gaps: divs with no row semantics. Meta spans unlabelled. The confirm panel is not associated with the row.
- css: `.atlas-backup__entry`, `.atlas-backup__entry-main`, `.atlas-backup__meta`

### BK-13 · Restore link button

- file: `Backup.svelte:279-286`
- kind: button
- markup: `<button class="atlas-backup__link">Restore</button>`
- interactions: sets `pendingRestore`, opening an inline confirm below the row.
- a11y gaps: opening the confirm moves no focus and announces nothing. The confirm sits after the whole list, so Tab must pass every later Restore button.
- css: `.atlas-backup__link`
- reinvented: disclosure or dialog trigger.

### BK-14 · Inline confirm panel

- file: `Backup.svelte:289-308` (restore), `316-331` (erase), `368-383` (import)
- kind: dialog
- markup: `<div class="atlas-backup__confirm">` + question + actions
- interactions: pointer only. No focus move, no trap, no Escape, no focus return.
- states: three variants share one class.
- a11y gaps: no `role="alertdialog"`, no `aria-modal`, no labelledby or describedby. This is the page's only destructive confirmation and it is a plain div.
- css: `.atlas-backup__confirm`, `.atlas-backup__confirm-actions`
- reinvented: `AlertDialog`. The codebase already has a native `<dialog>` for watchlist (779-810), so there are two competing confirm patterns.

### BK-15 · Confirm primary button

- file: `Backup.svelte:292-299, 319-326, 371-378`
- kind: button
- markup: `<button class="atlas-backup__button">`, plus `--danger` for erase
- states: labels "Restoring…", "Erasing…", "Importing…". Disabled while busy.
- a11y gaps: no focus-visible. Restore (replaces all data) and Import look identical. The danger button is not described by the question.
- css: `.atlas-backup__button`, `.atlas-backup__button--danger`

### BK-16 · Cancel link button

- file: `Backup.svelte:300-306, 327-329, 379-381`
- kind: button
- markup: `<button class="atlas-backup__link">Cancel</button>`
- states: never disabled, so an in-flight restore can outlive its confirmation.
- a11y gaps: 11px accent text, no underline, no focus ring.
- css: `.atlas-backup__link`

### BK-17 · Erase cloud backup link

- file: `Backup.svelte:333-340`
- kind: button
- markup: `<button class="atlas-backup__link atlas-backup__link--danger">`
- states: disabled while busy, danger color.
- a11y gaps: no icon, no describedby, no focus ring. Color is the only cue.
- css: `.atlas-backup__link`, `.atlas-backup__link--danger`

### BK-18 · Local-file action row

- file: `Backup.svelte:345-366`
- kind: toolbar
- markup: `<div class="atlas-backup__file-actions">`
- css: `.atlas-backup__file-actions`

### BK-19 · Export JSON button

- file: `Backup.svelte:346-353`
- kind: button
- markup: `<button class="atlas-backup__button">Export JSON</button>`
- interactions: builds a Blob, clicks a temporary `<a download>`, revokes the URL next frame.
- states: disabled while busy. No progress label.
- a11y gaps: no focus-visible. No live confirmation.
- css: `.atlas-backup__button`

### BK-20 · Import JSON label-button

- file: `Backup.svelte:354-365`
- kind: button
- markup: `<label class="atlas-backup__button atlas-backup__file-button">` + opacity-0 `<input type="file">`
- states: `.is-disabled` sets opacity and `pointer-events:none`, but the inner input stays tabbable and activatable.
- a11y gaps: the label is not focusable, so focus lands on an invisible input. No `aria-disabled` mirrors `is-disabled`.
- css: `.atlas-backup__button`, `.atlas-backup__file-button`, `.atlas-backup__file-input`
- reinvented: file input button.

### BK-21 · Hidden file input

- file: `Backup.svelte:359-364`
- kind: input
- markup: `<input class="atlas-backup__file-input" type="file" accept=".json,application/json">`
- a11y gaps: focusable but invisible. No accessible name. Invalid JSON is reported globally, not on the field.
- css: `.atlas-backup__file-input`

### BK-22 · Empty backups message

- file: `Backup.svelte:269-271`
- kind: empty-state
- markup: `<p class="atlas-backup__note">No backups yet.</p>`
- a11y gaps: no action, no status role.
- css: `.atlas-backup__note`

### BK-23 · Error message

- file: `Backup.svelte:389-391` (`status.lastError`), `392-394` (local `error`)
- kind: other
- markup: `<div class="atlas-backup__error">`
- states: two independent sources can render two stacked red lines with no distinction.
- a11y gaps: no `role="alert"`, no live region, no describedby. Raw `Error.message`.
- css: `.atlas-backup__error`

---

## Shell (`SH-*`)

### SH-01 · Atlas widget page root

- file: `src/core/components/widget-bar/widgetbar.ts:133-138`
- kind: page-shell
- markup: `div[data-atlas-widget][data-atlas-theme]`, `style.height = "100%"`, appended to the host page element
- interactions: none. It is the `parent` passed to `mount()` and the theme scope.
- states: `data-atlas-theme` rewritten on open (194). Mounted lazily once, kept alive across collapses (189-205). `mounted:true` is set before `definition.mount()`, so a throwing mount leaves a permanent empty root.
- a11y gaps: bare div, no role or label. Only Indicators supplies its own.
- css: attribute selectors only
- reinvented: mount host.

### SH-02 · Atlas widget tab button

- file: `widgetbar.ts:141-187`
- kind: tabs
- markup: cloned host `<button>` from `.widgetbar-tabs [data-name="right-toolbar"] button`, with `data-name="atlas-<id>"`, `aria-label`, `data-tooltip`, `aria-pressed="false"`, `tabindex="0"`
- interactions: click → `toggleWidget(id)`. Keyboard is the cloned host button's own. Active state comes from the host callback (120-131).
- states: pressed/unpressed, host active class, `atlas-active`. No disabled, no badge.
- a11y gaps: `aria-pressed` models a toggle, not a tab. `tabindex="0"` on every tab gives N tab stops instead of one roving stop. Injected SVG has no per-tab title. The fallback replaces the whole button content and destroys the host label.
- css: host classes plus `atlas-active`
- reinvented: tab primitive, cloned from a host node.

---

## Atoms (`AT-*`)

| ID    | Atom             | File                                               | Notes                                                                                                               |
| ----- | ---------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| AT-01 | `HalalStatusDot` | `src/core/components/halal/HalalStatusDot.svelte`  | Three-state dot. CSS lives in the watchlist block (`.atlas-halal-dot`) but it is used by Earnings and ChartInk too. |
| AT-02 | `EarningsFlag`   | `src/core/components/earnings/EarningsFlag.svelte` | Domain badge with a date. Also in the watchlist CSS block.                                                          |

---

## Theming and host assumptions

### Mount path

1. `src/main/index.ts` runs in the MAIN world at `document_start`.
2. The chart-ready hook constructs `WidgetBar` and calls `attach(widget)`.
3. `attach` (widgetbar.ts:87-106) reads `widgetbar()._widgetbar.layout`, scans same-origin iframes for `.widgetbar-wrap` (261-268), installs `findWidgetBar`, then calls `layout.createPage()` per definition.
4. `createPage` (108-139) builds `div[data-atlas-widget]` and appends it to `page.element()`.
5. `openWidget` calls `switchPage`, `setMinimizedState(false)`, `changeWidgetBarVisibility(true)`, `requestOptimalWidth()`, then `mountPage`.
6. `mountPage` (189-205) calls `mount(component, { target: context.parent })` where the target is inside the chart iframe.
7. There is no unmount contract. Collapsing the bar keeps Svelte state alive.
8. `pages` is imported by `widgetbar.ts:1`, so the widget-bar module depends on every page.

### CSS injection

`ensureStyles` (styles.ts:6-13) appends one `<style data-atlas-ui>` to the **chart iframe** head. The content is `ui.css?inline`, which now inlines `@ui-sdk/core/web.css` inside `@layer ui-sdk` (ui.css:1-5). One sheet for all seven pages.

Runtime styles outside the sheet:

- `EditorView.theme` in Indicators (41-95).
- Per-root custom properties from `applyTheme`.

### Token sampling

`applyTheme` samples only four values:

| Token            | Source                                                                                       |
| ---------------- | -------------------------------------------------------------------------------------------- |
| `--atlas-bg`     | first non-transparent background of `.widgetbar-pages`, `.widgetbar-tabs`, `.widgetbar-wrap` |
| `--atlas-fg`     | `color` of `.widgetbar-pages`, then `.widgetbar-tabs`                                        |
| `--atlas-border` | `border-color` of `.widgetbar-pages`                                                         |
| `--atlas-font`   | `font-family` of `.widgetbar-pages`                                                          |

A `MutationObserver` re-samples on `class`, `style`, and `data-theme` changes. It is constructed from the global `MutationObserver`, not the iframe window's, while `installFindWidgetBar` correctly uses `view.MutationObserver`. Mixed realms.

### Missing tokens (currently hard-coded)

- Shadow or elevation (14 literal shadow values).
- Focus ring (the same `color-mix(accent 60%)` recipe is copy-pasted 12 times).
- On-accent color (`#fff` at 4574, `#ffffff` at 2212).
- Warning color (`#f59e0b` at 4818 and 5076-5078).
- Inverse surface (`#2a2e39` on `#ffffff` at 2211-2212).
- Disabled opacity (0.45 in three places, 0.6 in three others).
- Z-index scale (`50`, `2147483646`, `2147483647`).
- Size and spacing scale.
- `--atlas-danger` distinct from `--atlas-down`. Destructive actions reuse the price-down red.

### Host assumptions that can break

- A same-origin iframe contains `.widgetbar-wrap`.
- `.widgetbar-tabs [data-name="right-toolbar"]` exists and its **first** button is a usable clone template.
- New tabs insert before `[class^="filler-"]`.
- The active class is generated as `isActive-<hash>`. Atlas finds it by scanning `document.styleSheets` (216-258), with a catch that swallows cross-origin access.
- The icon slot is `[role="img"]` and does not size a bare SVG.
- Theme detection reads `theme-dark` / `theme-light` on `documentElement`, then falls back to `color-scheme`.

### The widget tab bar

The host renders the strip, its DOM, tooltips, active class, filler, and keyboard behavior. Atlas only adds buttons: it clones a host button, rewrites label, tooltip, and icon, inserts it before the filler, strips `isActive-*`, attaches a click listener, and mirrors the host active callback into `aria-pressed`, `atlas-active`, and the discovered class.

Atlas controls: existence, order, label, icon, pressed state.

Atlas does not control: tablist semantics, roving tabindex, tooltip rendering, bar width, visibility, or close/collapse.

---

## CSS ownership

All ranges are `src/core/components/ui/ui.css` (5,206 lines).

| Feature    | Prefixes                                                                                                                | Lines                           |
| ---------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| Shared     | `[data-atlas-theme]`, `.atlas-page`, `.atlas-card`, `.atlas-muted`, `.atlas-label`, `.atlas-button*`, `.atlas-input`    | 1-251                           |
| Watchlist  | `.atlas-watchlist__*`, `.atlas-symbol-color-ribbon*`, `.atlas-color-ribbon`, `.atlas-halal-dot`, `.atlas-earnings-flag` | 253-2010                        |
| Earnings   | `.atlas-earnings`, `.atlas-earnings__*`, `@keyframes atlas-earnings-spin`                                               | 2011-2238                       |
| Indicators | `.atlas-indicators`, `.atlas-pine-*`                                                                                    | 2240-2558                       |
| ChartInk   | `.atlas-chartink__*`                                                                                                    | 2560-2634, 2745-3182            |
| IPO        | `.atlas-ipo__*`                                                                                                         | 2636-2744                       |
| Journal    | `.atlas-journal__*`                                                                                                     | 3183-4525, 4714-4844, 5121-5206 |
| Backup     | `.atlas-backup__*`, 28 rules, no root rule                                                                              | 4527-4712                       |
| Capital    | `.atlas-capital__*`                                                                                                     | 4845-5143                       |

Cross-feature borrowings:

- `.atlas-watchlist__header` is the de-facto page header. Backup, ChartInk, and IPO use it.
- `.atlas-watchlist__chevron` is used by IPO.
- `.atlas-watchlist__menu` is used by Journal (4328) and ChartInk.
- `.atlas-journal__input` is extended by Capital selects (4977).
- `.atlas-journal__dialog-actions` is used by Capital (5139).
- `.atlas-halal-dot` and `.atlas-earnings-flag` live in the watchlist block but are used elsewhere.
- `.atlas-color-ribbon` has no base rule, only nested ones (1695, 1437).

### `!important`

Exactly one: `Indicators.svelte:89`, `.cm-selectionBackground`, needed to beat CodeMirror's inline default.

### Hard-coded hex outside the token block

- `ui.css:185` `#ffffff`, `ui.css:189` `#000000`
- `ui.css:270-273`, `281-285` journal theme overrides
- `ui.css:2021-2024`, `2028-2031` earnings theme overrides
- `ui.css:510` `#f7b924` favorite star
- `ui.css:1302-1308` favorite selected colors
- `ui.css:2211-2212` toast
- `ui.css:4574` `#fff`
- `ui.css:4818`, `5076-5078` `#f59e0b`
- `src/core/components/color-ribbon/colors.ts:4-12` seven palette hexes
- `Indicators.svelte:118` `#2962FF` inside the generated Pine template

### Inline styles outside the token block

- `ColorRibbon.svelte:22`
- `SymbolColorRibbon.svelte:186, 187, 205`
- `JournalTrades.svelte:220, 265`
- `ChartInkTable.svelte:211, 212`
- `IpoTable.svelte:172, 173`
- `WatchlistTable.svelte:217-222`
- `WatchlistContextMenu.svelte:163, 164, 201, 263`
- `widgetbar.ts:135`
- `styles.ts:65-66`

---

## Duplication

| Pattern                                     | Where                                                                                                                                                                                                                      |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hand-rolled dropdown with no arrow keys     | Indicators `.atlas-pine-menu` (528-651), watchlist `.atlas-watchlist__menu` (395-452), Journal submenu (3246), filter menu (3289), switcher menu (4283), ChartInk groups, SymbolColorRibbon palette. Six implementations.  |
| Hand-rolled primary / link / danger buttons | Backup (4568-4605), Indicators `__save`/`__play` (2380-2420), watchlist (903-941), Journal (3531, 3744), Capital (5112), ChartInk (3124). Only `.atlas-button` has a focus ring.                                           |
| Focus-ring recipe copy-pasted               | ui.css:192, 338, 372, 513, 649, 1311, 1431, 1482, 1523, 1690, 1754, 2001. Absent in Indicators and Backup.                                                                                                                 |
| Status/footer bar                           | `.atlas-pine-statusbar` (2534), `.atlas-chartink__footer` (2602), `.atlas-watchlist__footer` (2616), `.atlas-ipo__footer` (2727). Four copies.                                                                             |
| Page header                                 | `.atlas-watchlist__header` (288), `.atlas-earnings__header` (2034), `.atlas-ipo__header` (2636), `.atlas-chartink__header`, `.atlas-journal__header` (3185), Backup reuse. Six variants, no heading element.               |
| Section label                               | `.atlas-pine-menu-label` (2501), `.atlas-backup__section` (4630), `.atlas-earnings__section-title` (2183), `.atlas-journal__legs-heading` (4024).                                                                          |
| Empty state                                 | `.atlas-pine-menu-empty` (2509), `.atlas-backup__note` (270), `.atlas-watchlist__state.is-empty` (1972), `.atlas-chartink__groups-empty` (3057), `.atlas-capital__empty` (5005), `.atlas-journal__execution-empty` (5122). |
| Hand-rolled segmented/range control         | `.atlas-backup__chip` (4614), Journal segmented (3875), Journal period (4473), Journal range (4489), IPO range (2652), ChartInk select (3108).                                                                             |
| Competing confirm patterns                  | Native `<dialog>` (779-810), inline `.atlas-backup__confirm` (4668), inline `.atlas-journal__confirm` (3525), `window.confirm` (Indicators:316). Four ways.                                                                |
| File-picker button                          | Backup (4694-4712), Journal (3697, 3278).                                                                                                                                                                                  |
| Error surface as bare colored text          | `.atlas-backup__error` (4684), `.atlas-chartink__error` (2988), `.atlas-journal__dialog-error` (3724), `.atlas-journal__preview-errors` (3714), `.atlas-pine-status`.                                                      |
| `title`-only names on icon buttons          | Indicators 419, 462, 499; recurs across ChartInk and Journal headers.                                                                                                                                                      |
| Full page reload to refresh                 | `Indicators.svelte:309, 341, 350`.                                                                                                                                                                                         |

## Counts

- Distinct elements: **50**
- Zero keyboard support: **26**
- Of 24 interactive blocks: **18** rely only on native button activation
- No `:focus-visible` styling: **19**
