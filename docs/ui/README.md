# Atlas design system

Status: **draft, pending approval.** Nothing is migrated until [plan.md](plan.md)
is approved.

## The idea

There is one design system. It lives in `src/core/components/ui/`.

Everything common goes there: layout, buttons, inputs, dropdowns, dialogs,
tables, badges, and the domain atoms used by more than one page. A page composes
these. A page does not invent a control.

This replaces the current state: 46 UI files, 12 menu implementations, 4 confirm
implementations, 10 tables, and 5,200 lines of CSS with one rule per page.

## Where things live

| Path                            | Holds                                                       | Rule                                                                      |
| ------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------- |
| `src/core/components/ui/`       | The design system: tokens, base CSS, every shared component | The only place UI primitives are defined                                  |
| `src/core/components/<domain>/` | A domain atom used by one feature                           | Only when it is not shared                                                |
| `src/core/pages/<page>/`        | Composition and data wiring                                 | No raw `<button>`, `<input>`, `<select>`, `role="menu"`, or `width` hacks |
| `src/core/components/ui/ui.css` | Tokens and component CSS, injected into the chart iframe    | No `<style>` blocks anywhere                                              |

`@ui-sdk/svelte` is imported only inside `src/core/components/ui/`.

## Use the prebuilt parts

ui-sdk ships the controls. Import its parts directly in the page, then style
them with `[data-slot]` rules. Do not build an Atlas wrapper for a component
ui-sdk already provides.

| Need                                     | Use                                                              |
| ---------------------------------------- | ---------------------------------------------------------------- |
| Dropdown, context menu                   | `@ui-sdk/svelte/menu` parts                                      |
| Dialog, confirm                          | `@ui-sdk/svelte/dialog`, `alert-dialog` parts                    |
| Field, input, textarea, number, date     | `field`, `input`, `textarea`, `number-input`, `date-input` parts |
| Select, combobox                         | `select`, `combobox` parts                                       |
| Checkbox, radio, switch                  | `checkbox`, `radio`, `switch` parts                              |
| Segmented, tabs, disclosure              | `segmented-control`, `tabs`, `collapsible` parts                 |
| Popover, tooltip, toast                  | `popover`, `tooltip`, `toast` parts                              |
| Avatar, scroll area, toolbar, file input | the matching parts                                               |

The full mapping is in [components.md](components.md).

## Atlas owns behavior, not looks

ui-sdk has no data table and no editor. Those are the only components Atlas
builds: `DataTable`, `CodeEditor`, `SymbolSearch`, and three chart atoms.

Badges, stats, alerts, empty states, and page layout are CSS classes in
`ui.css`, not components. A page writes plain markup with those classes.

## Styling

1. Style by `[data-slot="..."]`.
2. Use ui-sdk's `--ui-*` tokens first.
3. Add the `--atlas-*` mapping only when the chart theme is applied.
4. No `<style>` blocks.

## Foundations

Defined in [tokens.md](tokens.md).

| Group   | Tokens                                                                                 |
| ------- | -------------------------------------------------------------------------------------- |
| Surface | `--atlas-bg`, `--atlas-panel`, `--atlas-hover`, `--atlas-border`                       |
| Text    | `--atlas-fg`, `--atlas-muted`, four font sizes                                         |
| Intent  | `--atlas-accent`, `--atlas-up`, `--atlas-down`, `--atlas-danger`, `--atlas-focus-ring` |
| Size    | `--atlas-control-xs` 22px, `-sm` 26px, `-md` 30px, `--atlas-row` 28px                  |
| Shape   | `--atlas-radius-control` 4px, `--atlas-radius-panel` 6px                               |
| Depth   | `--atlas-shadow-menu`, `--atlas-shadow-dialog`, `--atlas-overlay`                      |

ui-sdk ships its own `--ui-*` palette. The design system maps all 18 tokens to
`--atlas-*` and forces `color-scheme` to follow the chart theme, not the OS.

## CSS

- `ui.css` starts with `@layer ui-sdk;` then imports `@ui-sdk/core/web.css`.
- ui-sdk rules live in the `ui-sdk` layer. Atlas rules are unlayered, so our
  overrides win without `!important`.
- Component styles are scoped by `[data-slot="..."]`.
- No color literal outside the token block. No `!important`. No generated ids.

## Rules

1. A page imports from `@atlas/core/components/ui`, never from `@ui-sdk`.
2. A page has no raw interactive element.
3. A page has no `<style>` block.
4. A new visual value is a token. A new control is a component variant.
5. Every control has an accessible name.
6. Every overlay goes through `Dialog`, `Dropdown`, `Popover`, or `Tooltip`.
7. Every list and table is keyboard operable.
8. A page-specific class is a review failure.
9. One component, one short section in [components.md](components.md).
10. A component ships with a keyboard check in both themes.

## Adding something

1. Is there a ui-sdk part? Use it directly.
2. Is it only a look? Add a class in `ui.css`.
3. Does it need behavior ui-sdk does not have? Build a component, write a
   section in [components.md](components.md), then migrate the call sites.

## Definition of done

- `pnpm check` and `pnpm test` pass.
- Checked in Chrome, in the chart iframe, in both themes.
- Keyboard only: Tab in, arrows move, Escape closes, focus returns.
- Old CSS deleted.
- No token added for one page.

## Files

| Path                    | Purpose                                           |
| ----------------------- | ------------------------------------------------- |
| `docs/ui/README.md`     | This document.                                    |
| `docs/ui/components.md` | The component catalog and variants.               |
| `docs/ui/inventory.md`  | What exists today, per page, and what it becomes. |
| `docs/ui/tokens.md`     | Token contract and the `--ui-*` map.              |
| `docs/ui/plan.md`       | Risks, gates, order, and per-page change list.    |
| `docs/ui/ui-sdk-map.md` | Every ui-sdk component and its verdict.           |
| `docs/ui/archive/`      | Superseded element-level pass. Reference only.    |
