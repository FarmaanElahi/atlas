# ui-sdk coverage map

Status: **proposed.** Every component in `@ui-sdk/svelte` `0.1.0-beta.13`, and
what Atlas does with it. This page exists so that no capability is missed in
either direction: we do not rebuild what ui-sdk ships, and we do not adopt what
we do not need.

Source of truth: `node_modules/@ui-sdk/svelte/docs/components/` (55 components)
and `docs/utilities/` (2 utilities).

## Legend

| Mark          | Meaning                                                           |
| ------------- | ----------------------------------------------------------------- |
| **ADOPT**     | The kit wraps it.                                                 |
| **CANDIDATE** | Needed only if the inventory confirms the use case.               |
| **OWN**       | ui-sdk has no equivalent. Atlas builds it.                        |
| **SKIP**      | Not needed for a chart overlay. Recorded so we do not revisit it. |

## Components

| Component         | Import                             | Verdict | Used for                                                         |
| ----------------- | ---------------------------------- | ------- | ---------------------------------------------------------------- |
| Accordion         | `@ui-sdk/svelte/accordion`         | SKIP    | Indicator settings groups, if they need collapsing.              |
| Alert Dialog      | `@ui-sdk/svelte/alert-dialog`      | ADOPT   | Delete confirmations: symbol, list, trade, capital entry.        |
| Autocomplete      | `@ui-sdk/svelte/autocomplete`      | SKIP    | Free-text symbol entry in TradeEditor.                           |
| Avatar            | `@ui-sdk/svelte/avatar`            | ADOPT   | Symbol logo chips in search results and rows.                    |
| Button            | `@ui-sdk/svelte/button`            | ADOPT   | Every button and icon button.                                    |
| Calendar          | `@ui-sdk/svelte/calendar`          | SKIP    | Journal custom range, only if a calendar beats text entry.       |
| Carousel          | `@ui-sdk/svelte/carousel`          | SKIP    | No slide content.                                                |
| Checkbox          | `@ui-sdk/svelte/checkbox`          | ADOPT   | Menu check items, bulk select, schedule toggles.                 |
| Collapsible       | `@ui-sdk/svelte/collapsible`       | ADOPT   | Journal trade detail expansion.                                  |
| Color Picker      | `@ui-sdk/svelte/color-picker`      | SKIP    | The ribbon is a fixed palette, not a color picker.               |
| Combobox          | `@ui-sdk/svelte/combobox`          | ADOPT   | Symbol search. Replaces `SymbolSearchDialog` internals.          |
| Command           | `@ui-sdk/svelte/command`           | SKIP    | A global "jump to" palette. Not requested yet.                   |
| Date Input        | `@ui-sdk/svelte/date-input`        | ADOPT   | Journal custom range start and end.                              |
| Date Picker       | `@ui-sdk/svelte/date-picker`       | SKIP    | Range preset popover.                                            |
| Dialog            | `@ui-sdk/svelte/dialog`            | ADOPT   | Create list, create journal, import, trade editor.               |
| Drawer            | `@ui-sdk/svelte/drawer`            | SKIP    | The widget bar is already a side panel.                          |
| Field             | `@ui-sdk/svelte/field`             | ADOPT   | Every labelled control, with error and description.              |
| File Input        | `@ui-sdk/svelte/file-input`        | ADOPT   | Journal import and backup restore.                               |
| Hover Card        | `@ui-sdk/svelte/hover-card`        | SKIP    | No preview-on-hover content.                                     |
| Image Cropper     | `@ui-sdk/svelte/image-cropper`     | SKIP    | No image editing.                                                |
| Input             | `@ui-sdk/svelte/input`             | ADOPT   | Text and search fields.                                          |
| Label             | `@ui-sdk/svelte/label`             | ADOPT   | Standalone labels only. Prefer `Field` inside forms.             |
| Listbox           | `@ui-sdk/svelte/listbox`           | ADOPT   | Always-visible pickers, such as the color list.                  |
| Menu              | `@ui-sdk/svelte/menu`              | ADOPT   | Row context menu, header overflow, filter menu.                  |
| Menubar           | `@ui-sdk/svelte/menubar`           | SKIP    | No application menu bar.                                         |
| Meter             | `@ui-sdk/svelte/meter`             | SKIP    | Capital allocation, if a bar is clearer than a stat.             |
| Navigation Menu   | `@ui-sdk/svelte/navigation-menu`   | SKIP    | The widget bar owns top-level navigation.                        |
| Number Input      | `@ui-sdk/svelte/number-input`      | ADOPT   | Quantity, price, charges, capital amounts.                       |
| OTP Input         | `@ui-sdk/svelte/otp-input`         | SKIP    | No code entry.                                                   |
| Pagination        | `@ui-sdk/svelte/pagination`        | SKIP    | Tables scroll, they do not page.                                 |
| Password Input    | `@ui-sdk/svelte/password-input`    | SKIP    | No password entry.                                               |
| Popover           | `@ui-sdk/svelte/popover`           | ADOPT   | Filter panels, custom range, color palette.                      |
| Preferences       | `@ui-sdk/svelte/preferences`       | SKIP    | Persisting density or theme overrides, if we add them.           |
| Progress          | `@ui-sdk/svelte/progress`          | SKIP    | Import and backup progress.                                      |
| Radio             | `@ui-sdk/svelte/radio`             | ADOPT   | Menu radio items, split mode, side selection.                    |
| Rating            | `@ui-sdk/svelte/rating`            | SKIP    | No rating input.                                                 |
| Resizable         | `@ui-sdk/svelte/resizable`         | SKIP    | The host widget bar owns width.                                  |
| Scroll Area       | `@ui-sdk/svelte/scroll-area`       | ADOPT   | Table bodies and long dialogs, for consistent scrollbars.        |
| Segmented Control | `@ui-sdk/svelte/segmented-control` | ADOPT   | Side, period, long/short, split mode.                            |
| Select            | `@ui-sdk/svelte/select`            | ADOPT   | Small closed lists: broker, account, column set.                 |
| Separator         | `@ui-sdk/svelte/separator`         | ADOPT   | Menu, toolbar, and dialog dividers.                              |
| Slider            | `@ui-sdk/svelte/slider`            | SKIP    | No continuous value in the current UI.                           |
| Switch            | `@ui-sdk/svelte/switch`            | SKIP    | Boolean settings, such as schedule or privacy.                   |
| Tabs              | `@ui-sdk/svelte/tabs`              | ADOPT   | Journal trades/executions, earnings sections.                    |
| Textarea          | `@ui-sdk/svelte/textarea`          | ADOPT   | Trade notes.                                                     |
| Time Input        | `@ui-sdk/svelte/time-input`        | SKIP    | Execution time entry, if it becomes editable.                    |
| Timeline          | `@ui-sdk/svelte/timeline`          | SKIP    | No event feed.                                                   |
| Toast             | `@ui-sdk/svelte/toast`             | ADOPT   | Save, import, and delete feedback. Replaces console-only errors. |
| Toggle            | `@ui-sdk/svelte/toggle`            | ADOPT   | Pressed-state actions, such as favorite or flag.                 |
| Token Input       | `@ui-sdk/svelte/token-input`       | SKIP    | Trade tags, if tags become first-class.                          |
| Toolbar           | `@ui-sdk/svelte/toolbar`           | ADOPT   | Header action rows. Gives one tab stop with arrow keys.          |
| Tooltip           | `@ui-sdk/svelte/tooltip`           | ADOPT   | Icon-only buttons, truncated cells, shortcuts.                   |
| Tree              | `@ui-sdk/svelte/tree`              | SKIP    | Indicator groups, if they become nested.                         |
| Trigger Menu      | `@ui-sdk/svelte/trigger-menu`      | SKIP    | No caret-triggered suggestions.                                  |
| Waterfall         | `@ui-sdk/svelte/waterfall`         | SKIP    | No trace view.                                                   |

## Utilities

| Utility                           | Import                         | Verdict | Used for                                                     |
| --------------------------------- | ------------------------------ | ------- | ------------------------------------------------------------ |
| `useAsyncOptions`                 | `@ui-sdk/svelte/async-options` | ADOPT   | Symbol search with cancellation and stale-response handling. |
| `useShortcut` / `useShortcutHint` | `@ui-sdk/svelte/shortcuts`     | ADOPT   | Row actions, Escape handling, shortcut hints in menus.       |

## Atlas-owned

ui-sdk has no equivalent. These are first-class kit components and need the same
documentation standard.

| Component           | Why ui-sdk cannot cover it                                                             |
| ------------------- | -------------------------------------------------------------------------------------- |
| `PageShell`         | Header, body, and table layout for a widget page.                                      |
| `DataTable`         | Dense grid with sortable columns, sticky head, row selection, keyboard row navigation. |
| `Badge`             | Small count and tone label. ui-sdk ships no badge part.                                |
| `Stat`              | Label, value, delta, and sub-line, used by journal and capital.                        |
| `EmptyState`        | Icon, message, and action for an empty table.                                          |
| `Kbd`               | Keycap display. `useShortcutHint` gives the text, not the markup.                      |
| `Spinner`           | Loading indicator. `Progress` is a bar, not a spinner.                                 |
| `ColorRibbon`       | Fixed broker color palette attached to a row.                                          |
| `SymbolColorRibbon` | Ribbon plus halo, overlay on the host row.                                             |
| `ColorSwatch`       | One palette entry with selected state.                                                 |
| `HalalStatusDot`    | Three-state domain indicator.                                                          |
| `EarningsFlag`      | Domain badge with a date.                                                              |
| `SymbolAvatar`      | Falls back to initials when no logo exists. Thin wrapper on `Avatar`.                  |
| `CodeEditor`        | CodeMirror host. ui-sdk has no editor.                                                 |
| `ToneValue`         | Numeric text with up/down/flat tone.                                                   |

## Rules

1. A `SKIP` means no page may use that component without a new decision in this
   file.
2. A `CANDIDATE` needs an inventory citation before it is built.
3. An `ADOPT` component gets a doc page under `docs/ui/kit/` before code.
4. `OWN` components follow the same docs, tokens, and a11y bar as the rest.
5. If ui-sdk adds a component that replaces an `OWN` one, record it here and
   plan the swap. Do not keep both.
