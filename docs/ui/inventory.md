# Current UI inventory

Status: **complete, high level.** A full element-by-element appendix existed in an
earlier pass. This is the working view: per page, what exists, what it becomes,
and what is wrong today.

## Coverage

| Page       | UI elements | Hand-rolled menus | Tables | Main problem                                             |
| ---------- | ----------- | ----------------- | ------ | -------------------------------------------------------- |
| Watchlist  | 69          | 4                 | 1      | Three menu systems, one with arrow keys                  |
| Journal    | 92          | 3                 | 5      | No keyboard menus, div-based modals, 20 `title` tooltips |
| ChartInk   | 42          | 2                 | 1      | No keyboard menus, no table ARIA                         |
| Earnings   | 15          | 1                 | 1      | Mostly sound; table ARIA is missing                      |
| IPO        | 16          | 1                 | 1      | No keyboard menus, pointer-only context menu             |
| Indicators | 24          | 1                 | 0      | `role="menu"` with no keyboard contract                  |
| Backup     | 23          | 0                 | 0      | No focus ring anywhere                                   |
| Shell      | 2           | 0                 | 0      | Widget tabs clone a host DOM node                        |
| **Total**  | **283**     | **12**            | **9**  |                                                          |

The halal dot and the earnings flag are counted once per page, even though
both are shared.

## Watchlist

**Exists now**

- Switcher menu with arrow keys. Overflow menu without them. Context menu
  without focus at all. Color palette without a keyboard path.
- Table rows are one large `<button>`. Cells cannot be read per column.
- Column resize is pointer-only.
- Four dialogs share a native `<dialog>` shell but one has no accessible name.
- Symbol search is a hand-rolled combobox with no ARIA wiring.

**Becomes**

ui-sdk `Menu`, `Dialog`, `Field`, `Input`, `Combobox` parts; Atlas `DataTable`;
CSS patterns for badges, stats, and empty states; existing chart atoms.

**Deletes:** `.atlas-watchlist__*`, `.atlas-symbol-color-ribbon*`,
`.atlas-color-ribbon`, `.atlas-halal-dot`, `.atlas-earnings-flag`.

## Journal

**Exists now**

- Four menus, none with a full keyboard contract. One has no click-outside close.
- Four div-based modals with no focus trap, no initial focus, and no restore.
  Two dialogs in the same feature already use native `<dialog>`.
- Five tables. One declares a table role and is still incomplete.
- No arrow-key row navigation. The shared helper exists but is not imported.
- 20 `title` tooltips that keyboard and touch users cannot reach.
- Tabs use `role="tablist"` with no panels and no arrow keys.

**Becomes**

`Page`, `Section`, `Toolbar`, `Button`, `Field`, `Input`, `Dropdown`, `Dialog`,
`Table`, `Tabs`, `Disclosure`, `Stat`, `Badge`, `ToneValue`, `EmptyState`,
`Alert`, `Avatar`, `SymbolAvatar`.

**Deletes:** `.atlas-journal__*`, `.atlas-capital__*`.

**Decision needed:** `TradePage` and `TradeTotals` have two incompatible type
definitions. See [plan.md](plan.md#open-decisions).

## ChartInk

**Exists now**

- Two menus, neither with arrow keys.
- `data-layout` is computed but has no CSS.
- Number-key shortcuts 1–9 are invisible in the UI.
- Column resize is pointer-only.
- The halal dot announces earnings instead of halal status.

**Becomes**

`Page`, `Toolbar`, `Button`, `Field`, `Input`, `Dropdown`, `Dialog`, `Table`,
`Badge`, `EmptyState`, `Alert`, `Toast`, `Avatar`, `ToneValue`, `ColorSwatch`.

**Deletes:** `.atlas-chartink__*`.

## Earnings

**Exists now**

- One overflow menu, and it is the **only** menu in the app with the full
  keyboard contract. It is the reference implementation.
- Table headers use `role="row"` and `role="columnheader"` with no table
  ancestor.
- The row `aria-label` replaces the cell text, so the change percent is never
  announced.
- A refresh error is silent when cached rows exist.

**Becomes**

`Page`, `Toolbar`, `Button`, `Input`, `Dropdown`, `Table`, `Disclosure`, `Badge`,
`ToneValue`, `EmptyState`, `Toast`, `Avatar`, `HalalStatusDot`.

**Deletes:** `.atlas-earnings__*`.

## IPO

**Exists now**

- Range control is a group of toggle buttons, not a radio group.
- The columns menu gets no focus on open and has no arrow keys.
- The context menu is right-click only. No Shift+F10.
- No logo lookup; always a monogram.
- Table headers have no ARIA roles at all.

**Becomes**

`Page`, `Toolbar`, `Button`, `Dropdown`, `Table`, `Badge`, `ToneValue`,
`EmptyState`, `Toast`, `Avatar`.

**Deletes:** `.atlas-ipo__*`.

## Indicators

**Exists now**

- A script menu with `role="menu"` and no arrow keys or focus move.
- Five icon buttons named only by `title`.
- Save and reload trigger a full broker page reload.
- Status text has no live region, so every save error is silent.
- CodeMirror is the only editor and is fine. It keeps its own theme.

**Becomes**

`Page`, `Toolbar`, `Button`, `Dropdown`, `Input`, `Kbd`, `Alert`, `CodeEditor`.

**Deletes:** `.atlas-indicators`, `.atlas-pine-*`.

## Backup

**Exists now**

- **No `:focus-visible` rule anywhere in the block.**
- Buttons re-implement `.atlas-button` and lose focus styling.
- Three inline confirm panels are plain divs with no dialog semantics.
- Two independent error channels can render two stacked red lines.
- The file picker is a label wrapping an invisible input, so focus lands on
  something nobody can see.

**Becomes**

`Page`, `Section`, `Button`, `Field`, `Choice`, `Dialog`, `Alert`, `Stat`,
`EmptyState`.

**Deletes:** `.atlas-backup__*`.

## Shell

**Exists now**

- Each widget tab clones a host `<button>` node and rewrites it.
- The strip has one tab stop per tab instead of one roving stop.
- `aria-pressed` models a toggle, not a tab.

**Becomes**

`Page` for the mount host. `Tabs` only if we choose to render our own tab.

**Decision needed:** keep the host clone, or render our own tab. See
[plan.md](plan.md#open-decisions).

## Cross-cutting problems

These are the reasons the pages look different. Fixing them fixes every page.

1. **12 menu implementations, 2 with full keyboard support.** One `Dropdown`
   replaces all of them.
2. **4 confirm patterns.** One `Dialog` variant replaces all of them.
3. **10 tables, 1 with a table role, 0 with a complete model.** One `Table`
   replaces all of them.
4. **69 elements with no keyboard support.** Most are display-only. The
   interactive ones are menus, resizers, and pointer-only actions.
5. **20 `title` tooltips.** None work on focus or touch. One `Tooltip` replaces
   them.
6. **Focus rings exist in one button family.** Every clone dropped them. The
   design system owns focus styling once.
7. **Four toast and error channels with no live region.** One `Toast` and one
   `Alert` replace them.
8. **Two page-level refresh shortcuts reload the whole broker page.** Out of
   scope for UI, but the migration will touch it.

## Status board

| Step | Scope                                                     | Status |
| ---- | --------------------------------------------------------- | ------ |
| G0   | Spike: one dropdown and one dialog in the real chart      | todo   |
| G1   | Tokens and the `--ui-*` map                               | todo   |
| G2   | Build the 27 components in [components.md](components.md) | todo   |
| G3   | Watchlist                                                 | todo   |
| G3   | Journal                                                   | todo   |
| G3   | ChartInk                                                  | todo   |
| G3   | Earnings                                                  | todo   |
| G3   | IPO                                                       | todo   |
| G3   | Indicators                                                | todo   |
| G3   | Backup                                                    | todo   |
| G3   | Shell                                                     | todo   |
| G4   | Delete page CSS; target under 1,500 lines                 | todo   |
| G5   | Enforcement gate                                          | todo   |
