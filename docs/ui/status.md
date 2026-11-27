# Migration status

Last updated: 2026-11-23. The ui-sdk migration of every page is complete. This
file is the handoff. It does not depend on chat history.

## Rule

Use `@ui-sdk/svelte` parts directly in pages, in their intended composition. No
Atlas wrapper for a component ui-sdk already ships, and no Atlas markup where a
ui-sdk part exists (`DialogTitle`, `DialogClose`, `FieldSet`, `FieldLegend`,
`CheckboxGroup`, and so on).

Atlas builds only behavior ui-sdk lacks: data tables, the code editor, chart
atoms, and the page shell. Atlas CSS may size and position, but not re-skin a
ui-sdk part. Colors go through the `--ui-*` tokens on `[data-atlas-theme]`.

## Setup

| Item                             | State                                                                                   |
| -------------------------------- | --------------------------------------------------------------------------------------- |
| `@ui-sdk/core`, `@ui-sdk/svelte` | `0.1.0-beta.13`, pinned exact                                                           |
| `ui.css`                         | `@layer ui-sdk;` then `@import "@ui-sdk/core/web.css";`                                 |
| Theme                            | Default ui-sdk shape and spacing; Atlas maps its palette into `--ui-*` tokens           |
| Skill                            | `.agents/skills/ui-sdk/`, `skills-lock.json`                                            |
| Tests                            | `src/test/setup.ts` shims Popover, animations, contains, `ResizeObserver`, `matchMedia` |

`IntersectionObserver` must stay undefined in tests. Earnings relies on its
absence to fall back to immediate quotes.

## Completed migrations

### Watchlist

| File                          | Parts                                                                                                                                                    |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `WatchlistHeader.svelte`      | `Menu`, `MenuTrigger`, `MenuContent`, `MenuItem`, `MenuCheckboxItem`, `MenuSeparator`, `MenuGroup`, `MenuGroupLabel`, `Button` (per-list favorite stars) |
| `Watchlist.svelte`            | `Menu` + `createMenuController` for the row context menu                                                                                                 |
| `WatchlistCreateList.svelte`  | `Dialog`, `DialogTitle`, `DialogClose`, `Field`, `Input`, `Button`                                                                                       |
| `WatchlistCreateCombo.svelte` | `Dialog`, `DialogTitle`, `DialogClose`, `FieldSet`, `FieldLegend`, `CheckboxGroup`, `Checkbox`, `Input`, `Button`                                        |
| `WatchlistAddSection.svelte`  | `Dialog`, `DialogTitle`, `DialogClose`, `Field`, `Input`, `Button`                                                                                       |
| `WatchlistConfirm.svelte`     | `AlertDialog`, `AlertDialogTitle`, `AlertDialogDescription`, `AlertDialogClose`, `FieldError`                                                            |
| `WatchlistAddSymbol.svelte`   | `Dialog`, `DialogTitle`, `DialogClose`, `Input` + `useAsyncOptions`, `Avatar`, `Button`, `SymbolColorRibbon`                                             |
| `WatchlistSection.svelte`     | `AccordionItem`, `AccordionHeader`, `AccordionTrigger`, `AccordionPanel`                                                                                 |
| `WatchlistTable.svelte`       | `Accordion` per list, `ScrollArea`, `Avatar` in rows, `Button` empty state                                                                               |
| `WatchlistRow.svelte`         | `MenuContextTrigger`, `Avatar`, `AvatarImage`, `AvatarFallback`                                                                                          |
| `SymbolColorRibbon.svelte`    | Custom horizontal swatch palette; no clear row                                                                                                           |

### Other pages

| File                                     | Parts                                                                                        |
| ---------------------------------------- | -------------------------------------------------------------------------------------------- |
| `chartink/ChartInkHeader.svelte`         | `Menu`, `Button`                                                                             |
| `chartink/ChartInkAddScan.svelte`        | `Dialog`, `Field`, `Input`, `Button`                                                         |
| `chartink/ChartInkShortcutGroups.svelte` | `Dialog`, `Select`, `Button`                                                                 |
| `chartink/ChartInk.svelte`               | `Button`, `Toast`                                                                            |
| `chartink/ChartInkTable.svelte`          | `ScrollArea`, `Progress`, `Button` empty state, `Avatar` in rows                             |
| `backup/Backup.svelte`                   | `Button`, `SegmentedControl`, `FileInput`, `confirm()`, `Toast`                              |
| `indicators/Indicators.svelte`           | `Button`, `Toolbar`, `ToolbarButton`, `Input` + `createInputController`, `Menu`, `confirm()` |
| `ipo/Ipo.svelte`                         | `Button`, `SegmentedControl`, `Menu` (+ context menu controller), `Toast`                    |
| `ipo/IpoRow.svelte`                      | `Avatar`, `AvatarFallback`, `MenuContextTrigger`                                             |
| `ipo/IpoTable.svelte`                    | `ScrollArea`, `Progress`, `Button` empty state                                               |
| `earnings/EarningsHeader.svelte`         | `Button`, `Menu`                                                                             |
| `earnings/Earnings.svelte`               | `InputGroup`, `Input`, `InputClear`, `createInputController`, `Toast`                        |
| `earnings/EarningsSection.svelte`        | `AccordionItem`, `AccordionHeader`, `AccordionTrigger`, `AccordionPanel`                     |
| `earnings/EarningsTable.svelte`          | `ScrollArea`, `Accordion`, `Progress`, `Button` empty states, `Avatar` in rows               |

### Journal

| File                                      | Parts                                                                                                                                                 |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Journal.svelte`                          | `Menu`, `Tabs`, `SegmentedControl`, `DatePicker` + `Calendar` + `TimeInput` (custom range), `Switch`, `Meter`, `Progress`, `Field`, `Button`, `Toast` |
| `JournalCreateDialog.svelte`              | `Dialog`, `Field`, `Input`, `Button`                                                                                                                  |
| `AccountDialog.svelte`                    | `Dialog`, `Field`, `Input`, `Select`, `Button`                                                                                                        |
| `ImportDialog.svelte`                     | `Dialog`, `Field`, `Select`, `FileInput`, `Button`                                                                                                    |
| `CapitalDialog.svelte`                    | `Dialog`, `Field`, `Input`, `Select`, `Button`                                                                                                        |
| `TradeEditor.svelte`                      | `Dialog`, `Field`, `Textarea`, `SegmentedControl`, `Select`, `NumberInput`, `DateInput`, `TimeInput`, `Combobox`, `TokenInput`, `Avatar`, `Button`    |
| `JournalTrades.svelte`                    | `Dialog`, `Accordion` for details, `ScrollArea`, `Tree`, `Checkbox`, `Button`, `Avatar`                                                               |
| `JournalExecutions.svelte`                | `AlertDialog`, `Timeline`, `Toolbar`, `ToolbarButton`, `Button`, `FieldError`                                                                         |
| `symbol-search/SymbolSearchDialog.svelte` | `Dialog`, `Autocomplete` + `useAsyncOptions`, `Avatar`, `Button`                                                                                      |

| `components/command-palette/CommandPalette.svelte` | `Dialog`, `Command`, `CommandInput`, `CommandList`, `CommandItem`, `CommandGroup`, `CommandEmpty` |

The command palette is mounted once in the chart document by the widget bar and
opens with `Cmd/Ctrl+K`. It switches pages and closes the panel.

`WatchlistContextMenu.svelte` was deleted. Its CSS block was removed. Dead
`.atlas-journal__*` rules from the old shell were removed too.

## Component map

Every component ui-sdk ships was checked against the app.

Used directly: `Button`, `Input`, `InputGroup`, `InputClear`, `Textarea`,
`NumberInput`, `Select`, `Checkbox`, `CheckboxGroup`, `Field`, `FieldSet`,
`FieldLegend`, `FieldLabel`, `FieldDescription`, `FieldError`, `FileInput`,
`SegmentedControl`, `Tabs`, `Menu`, `Dialog`, `AlertDialog`, `Toast`,
`Switch` + `SwitchThumb`, `Avatar`, `Accordion`, `DatePicker` + `Calendar`
parts, `DateInput`, `TimeInput`, `TokenInput` + token parts, `Combobox`,
`useAsyncOptions`, `ScrollArea`, `Toolbar` + `ToolbarButton`,
`Timeline`, `Tree`, `Progress`, `Meter`, `Command`.

Atlas-owned because ui-sdk has no equivalent:

- **Data tables.** Grid rows, sticky headers, sort headers, column resizers,
  row keyboard navigation, section grouping. ui-sdk has no Table.
- **Code editor.** CodeMirror host in `Indicators`.
- **Chart atoms.** `ColorRibbon`, `SymbolColorRibbon`, `HalalStatusDot`,
  `EarningsFlag`.
- **Column resizing.** ui-sdk `Resizable` splits panes, not grid columns.
- **Page shell and host integration.** `.atlas-page`, the widget bar, and the
  iframe focus trap.

Deliberately not used, with the UI/UX impact:

| Components                                                                                                                                      | Why not                                                                                                            | Why it matters                                                                           |
| ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| `Tooltip`                                                                                                                                       | Native `title` is kept on purpose. Icon buttons have `aria-label` too.                                             | Low. A styled tooltip would be nicer on touch, but the information is already available. |
| `Preferences`                                                                                                                                   | It applies preference values as data attributes. Atlas persists settings in its own stores.                        | None. Using it would add a second state layer.                                           |
| `ColorPicker`                                                                                                                                   | Watchlist colors use a fixed semantic palette; the row uses a custom horizontal swatch palette that toggles clear. | Low. Arbitrary colors are not a product requirement.                                     |
| `Pagination`                                                                                                                                    | Not needed; the journal returns all trades.                                                                        | None, by product decision.                                                               |
| `Listbox`, `Radio`, `Label`, `Separator`                                                                                                        | Covered by `Combobox`, `Select`, `SegmentedControl`, `FieldLabel`, `MenuSeparator`, and `CommandSeparator`.        | None. The higher-level parts compose them.                                               |
| `Drawer`, `HoverCard`, `Carousel`, `ImageCropper`, `OTP`, `Password`, `Rating`, `Slider`, `Waterfall`, `Menubar`, `NavigationMenu`, `Resizable` | No surface in the extension uses their behavior. `Resizable` is for split panes, not table columns.                | None today.                                                                              |

## Dialog composition

The default rhythm comes from `DialogContent`: 24px padding and a 16px flex
gap. Our dialogs keep it:

- `DialogTitle` / `DialogDescription` / `DialogClose` are the header parts.
- A form or body wrapper uses `display: contents`, so its children take part in
  the content gap. The wrappers carry `.atlas-dialog-form` / `.atlas-dialog-body`;
  `ui.css` styles those classes, never the part selector.
- Errors use `FieldError match`. A standalone `FieldError` without `match` does
  not render, because ui-sdk only shows it for a matching field.
- The actions row is a plain flex row with the same gap (`.atlas-dialog-actions`).
- No per-dialog padding, width, border, or background overrides.
- Close controls are `DialogClose` with an icon child, so ui-sdk squares them.
- `WatchlistAddSymbol` and `SymbolSearchDialog` use the same composition; their
  `.atlas-add-symbol` wrapper is `display: contents`.
- `DialogContent` keeps an `aria-label` as a test hook; `DialogTitle` supplies
  the accessible name through `aria-labelledby`, which takes precedence.

Destructive confirmations use the same layout with `AlertDialog` parts:

```svelte
<AlertDialog
  bind:open
  onOpenChangeComplete={(next) => {
    if (!next) onClose();
  }}
>
  <AlertDialogBackdrop />
  <AlertDialogContent>
    <AlertDialogTitle>Delete this list?</AlertDialogTitle>
    <AlertDialogDescription>The list and its symbols are removed.</AlertDialogDescription>
    <div class="atlas-dialog-actions">
      <AlertDialogClose>Cancel</AlertDialogClose>
      <AlertDialogClose data-variant="destructive" action={remove}>
        {#snippet children(state)}
          {state.pending ? "Deleting…" : "Delete"}
        {/snippet}
      </AlertDialogClose>
    </div>
  </AlertDialogContent>
</AlertDialog>
```

A rejecting `action` keeps the alert dialog open and stores the reason in the
part's `error` state. Set your own message before rethrowing, then render it
with `<FieldError match>`.

Context menu controller:

```ts
const menu = createMenuController<{ symbol: string }>();
setContext(SYMBOL_MENU, menu);
// row
<MenuContextTrigger controller={menu} payload={{ symbol }}>...</MenuContextTrigger>
// page
<Menu controller={menu}>...</Menu>
```

Dialog close lifecycle:

```svelte
<Dialog bind:open modal onOpenChangeComplete={(next) => { if (!next) onClose(); }}>
```

Close asks the dialog to close (`open = false`), then unmounts after the exit, so
focus returns correctly.

Server search:

```ts
const search = useAsyncOptions(load, { debounce: 250, minLength: 1 });
```

Use `filter={false}` on `Autocomplete`, ignore `list-navigation` and
`escape-key` text changes (they are not new queries), and give each item
`label={key}` so `onValueChange` reports the key, not the rendered text.

Inputs that need focus from outside:

```ts
const field = createInputController();
// later
field.focus();
```

Use the controller instead of a DOM ref. `InputGroup` + `InputClear` is the
search composition; `InputClear` shows itself only while there is text.

Tests:

- Menu triggers open on `pointerdown`, not `click`.
- ui-sdk attaches button and input listeners through attachments, so `await tick()`
  after `mount` before interacting.
- Query `[data-slot="menu-*"]`, `[data-slot="dialog-content"]`,
  `[data-slot="alert-dialog-content"]`, `[data-slot="checkbox"]`.
- A ui-sdk `Dialog` can move focus after the test focuses a field; re-focus before key presses.

## Visual check

Checked in Chrome for Testing against `tv.dhan.co` on 2026-11-23, with the
extension loaded from `dist/` and a broker login:

- Watchlist: created a disposable list, added a section and a symbol, collapsed
  and expanded the section, then deleted the list through the `AlertDialog`
  (Cancel kept it, Delete removed it). The list and its symbols were removed
  afterwards. Row avatars render at 20px.
- Earnings: the `InputGroup` search filters rows, `InputClear` empties it and
  returns focus, and section collapse hides and restores the day's rows.
- Journal: the custom range uses `DatePicker` range mode, a calendar, and two
  `TimeInput`s. Live: the popup opens at 264px with 35 day cells, Monday-first
  (`en-IN`), 24-hour times, no overflow; selecting a range highlights start,
  middle and end; Cancel closes without changing the saved period. The tags
  field is a `TokenInput`; typing a tag and pressing Enter creates a chip, the
  remove button works, and the editor sits at 42px. The trade editor's fill row
  renders Select + two NumberInputs on the first line and DateInput +
  TimeInput on the second, at 398px wide with no horizontal overflow.
- Indicators: creating a script focuses the title `Input` and selects its whole
  value. The unsaved script was discarded by leaving the page; nothing was saved.
- ChartInk columns: the scan page's `atlas_json.columns` is converted to a
  `column_clause` for the process request. Previously only `scan_clause` was
  sent, so ChartInk returned its default Close / Chg% / Volume columns. The
  custom Turnover / Open / Low / High columns now come back from the scan.
  Verified against the public `cb-scan-2-2` scan: the process response returned
  close, %_change, turnover, open, low, and high.
- ChartInk open-range badges read those scan OHLC values. Visible rows also
  subscribe to live quotes, with the scan values as fallback.
- ChartInk and IPO headers, ranges, and empty states render correctly.
- No Atlas console errors or exceptions. The only warnings come from the host:
  missing TradingView studies, the Dhan analytics WebSocket, and the Dhan
  notification endpoint's CORS response.

Earlier checks on 2026-11-22 covered the Journal menu, tabs, dialogs, and the
narrow-panel column tiers. Tab cycling inside dialogs is handled by
`ui/dialog-focus.ts`, installed on the iframe document by `ensureStyles`.

## Testing coverage

Automated:

- `pnpm check` (typecheck, lint, format) is green.
- 491 tests in 64 files cover the page logic, the tables, the add-symbol search,
  the trade editor controls and tags, the watchlist dialogs, and the settings
  parsers. There is no end-to-end suite; the live checks are manual.

Live in Chrome for Testing with a broker login:

- Watchlist sections, avatars, add-symbol, and the delete `AlertDialog`.
- Earnings filter, clear, and section collapse.
- Journal custom range (`DatePicker` open, select, cancel), trade editor fill
  rows, symbol search, and tag chips.
- Indicators title focus/select; ChartInk and IPO empty states.
- The global command palette opens on `Cmd/Ctrl+K`, lists the seven pages and
  Close panel, and switches to Journal.
- Add symbol matches the previous dialog: 840×680, header and close, search bar,
  Symbol/Description columns, result rows with add/focus/remove actions, and
  the empty state. It is not a command palette.
- The print icons in the watchlist screenshot exposed a real row bug: the
  color-ribbon trigger was in normal flow, so each row was 44px tall and the
  flag sat above the row. It is now absolutely centered; rows measure 30px.
- Color ribbon: left click applies the last-used color; a second click clears it.
  Right-click opens the seven-swatch horizontal palette with no clear button;
  clicking the selected swatch clears it. The row context menu in Watchlist and
  IPO also uses a horizontal swatch row with no clear item. Palette styling was
  checked in Chrome; the interactions are covered by component and page tests.
- Watchlist favorites: the switcher keeps a star on every list row and puts
  favorited lists in a `Favorites` group above the remaining `Lists`. Stars
  for non-favorites appear on hover; favorited stars stay visible. Toggling
  the 50+ star added it to the top rail and `getFavorites()`; toggling it off
  removed both. The menu stayed open through the toggle, and the state was
  restored to empty.
- Add Symbol focus: the row's target button now closes the dialog, focuses the
  matching watchlist row, and selects that symbol on the chart. Verified by
  focusing TECHNOCRAFT; the chart was then restored to the previous AJMERA.
- Selection outline: `--atlas-selection-outline`,
  `--atlas-selection-width: 1.5px`, and `--atlas-selection-radius: 8px` are
  theme tokens. Watchlist, IPO, Earnings, ChartInk, and Add Symbol result rows
  all draw the same rounded outline; the Add Symbol row no longer uses a blue
  inset or a different background. Live: IPO row ANTALA and Earnings row
  BCSSL both showed the 1.5px white 8px outline; the chart was restored to
  AJMERA afterwards.
- Table headers: 13px/400 at 32px tall (`--atlas-table-header-height`), with
  numeric labels right-aligned over their columns. The weight matches
  TradingView rather than using a bold header. Watchlist, IPO, Earnings, and
  ChartInk share the rule. Live: the Watchlist header measured 13px and its
  tracks matched the rows.
- Watchlist switcher: the dropdown follows the native layout: action rows
  with icons (`Create new list…`, `Add combo list…`, `Rename`, `Delete list`,
  `Add section`), a separator, then list rows with symbol counts. The active
  list gets a solid accent row; favorites get their own group. Colored lists
  use the capitalized color name (`red` → `Red`) and a matching ribbon before
  the name; custom titles keep their casing. The menu is 340px wide with a
  shadow and scrolls if it exceeds the viewport. Live: the active `<20` row
  showed the blue fill, and `50+`/`👌Test` appeared under `Favorites` with
  counts 21 and 0. `Red`, `Green`, `Blue`, and `Yellow` each showed a
  matching ribbon and capitalised label.
- Watchlist widths: saved widths are sanitized at load (finite and > 0, else
  the default). The grid template applies the same pixel floors as the resizer
  (`minmax(...px, ...fr)`), so a narrow widget bar cannot shrink a price below
  a readable width. Visible columns are fitted from the saved choice: keep
  every selected column while the row can hold its minimums, then drop
  turnover, change, change %, and last in that order. At 401px all five
  selected columns render; toggles are no longer masked by fixed breakpoints.
  The resizer ignores zero-width measurements. This repaired a stored
  `-44fr` symbol / `0fr` change pair that had collapsed the grid into one
  column.
- Resize flicker: the Watchlist no longer has a `ResizeObserver`. Columns are
  fitted on mount and when the column menu opens, then stay stable while the
  bar is dragged; resizing only reflows CSS, as in the pre-migration version.
  Theme sampling also ignores inline width changes. A live 80px drag produced
  0 table child-list mutations, 0 theme writes, and no console errors. Every
  Atlas page root has an opaque `--atlas-bg` layer so a host repaint cannot
  flash through.
- Page headers: the switcher is `flex: 0 1 auto` with clipped overflow, and
  the action cluster is `flex: 0 0 auto`. A long list name now ellipsizes
  instead of reaching the add/menu buttons.

Not exercised live, and why:

- **Privacy `Switch`.** The journal has no capital entries in this account, so
  the performance row that hosts it is not rendered. The control is a
  two-line `Switch` binding to the same `privacy` setting the old `Toggle`
  wrote; it needs one check on a journal with capital.
- **Applying a custom range.** Apply would change the saved journal period, so
  the live pass stopped at selection and used Cancel. The combine/validate
  path is covered by the `customValue` types and the existing range logic; it
  still needs one round trip that is then restored.
- **Journal executions removal.** The account has no broker accounts, so the
  `AlertDialog` path cannot open. The same composition is live-checked through
  the Watchlist delete dialog.
- **Split trade, import preview, capital dialogs.** The test journal has no
  imported trades or capital data. Component tests cover the parsing and render
  logic, but the dialogs were not opened with real rows.
- **Backup destructive actions.** Not run, to avoid touching user data.
- **ChartInk with scans and IPO with rows.** Both pages are empty in this
  account; only their headers and empty states were checked.
- **Touch and very narrow viewports.** `DatePicker` presentation is a popover in
  this desktop pass; the sheet presentation on small touch screens is untested.
- **Console.** No Atlas errors or exceptions. Host-only warnings remain from
  missing TradingView studies and Dhan endpoints.

Known UI/UX gaps that are product work, not component gaps:

- Icon buttons rely on native `title` and `aria-label`, not a styled tooltip.
- There is no global settings surface; settings live in each page's header.
- The Custom range time fields are separate from the calendar. ui-sdk has no
  combined date-time picker, so this is the intended composition.
- Tables have no card layout for touch; they drop columns at narrow widths.

## Host integration

ui-sdk runs in the top-level realm while Atlas renders into the chart iframe.
Its own modal focus trap listens on the top document, so it cannot see the
iframe's focus. `ui/dialog-focus.ts` wraps Tab at the iframe document: it only
steps in at the first and last control of the top-most dialog.

## Known defects, still open

1. Bundle: `main.js` is about 3.0 MB development, 656 kB gzip. Needs splitting or a narrower import surface.
2. ChartInk `data-layout` is computed with no CSS.
3. IPO has no logo lookup.
4. `Journal` still has a `TradePage.trades` (`Trade[]`) vs `TradeSummary[]` mismatch and no `navigateTableRows`.
5. The split-trade dialog and the chart-note toast are covered by tests but were not exercised in Chrome: the test journal has no imported trades.
