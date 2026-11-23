# Token contract

Status: **proposed.** Nothing in this file is implemented yet except the
existing `--atlas-*` block, which is unchanged.

## 1. Where tokens come from

The chart iframe exposes almost no usable `--tv-*` variables. So Atlas samples
the host widget bar and writes the result onto the page root:

- `applyTheme(root)` in `src/core/components/ui/styles.ts` reads the computed
  background, text, border, and font from `.widgetbar-pages` and `.widgetbar-tabs`.
- It watches for host theme changes with a `MutationObserver`.
- The write target is the page root that `widgetbar.ts` creates.
- `widgetbar.ts:194` sets `data-atlas-theme="dark"` or `"light"` on the same root.

Every token below therefore has two sources of truth: a CSS fallback in
`ui.css`, and a runtime sample from the host. The CSS fallback must match the
standard TradingView themes.

## 2. Existing Atlas tokens

Defined in `src/core/components/ui/ui.css`, lines 6–55.

### Surfaces

| Token                 | Dark fallback | Meaning         |
| --------------------- | ------------- | --------------- |
| `--atlas-bg`          | `#131722`     | Page background |
| `--atlas-fg`          | `#d1d4dc`     | Primary text    |
| `--atlas-muted`       | `#787b86`     | Secondary text  |
| `--atlas-border`      | `#2a2e39`     | Hairline border |
| `--atlas-panel`       | `fg at 5%`    | Raised surface  |
| `--atlas-hover`       | `fg at 8%`    | Hover surface   |
| `--atlas-active-line` | `#1e222d`     | Active row      |

### Intent

| Token                       | Dark fallback   | Meaning                     |
| --------------------------- | --------------- | --------------------------- |
| `--atlas-accent`            | `#2962ff`       | Primary action, focus       |
| `--atlas-accent-fg`         | `#ffffff`       | Text on accent              |
| `--atlas-up`                | `#089981`       | Positive value              |
| `--atlas-down`              | `#f23645`       | Negative value, destructive |
| `--atlas-selection`         | `accent at 35%` | Text selection              |
| `--atlas-selection-outline` | `#ffffff`       | Selection ring              |

### Domain

| Token                      | Meaning                  |
| -------------------------- | ------------------------ |
| `--atlas-ribbon-empty`     | Unset color-ribbon slot  |
| `--atlas-syn-*` (8 tokens) | CodeMirror syntax colors |

### Typography and shape

| Token            | Value           |
| ---------------- | --------------- |
| `--atlas-font`   | Host font stack |
| `--atlas-radius` | `6px`           |

## 3. Proposed additions

These are additive. No existing token changes value.

### Sizes

| Token                | Value  | Replaces                       |
| -------------------- | ------ | ------------------------------ |
| `--atlas-control-xs` | `22px` | Ad-hoc `height: 22px`          |
| `--atlas-control-sm` | `26px` | Ad-hoc `height: 24px` / `26px` |
| `--atlas-control-md` | `30px` | Ad-hoc `height: 30px`          |
| `--atlas-row`        | `28px` | Ad-hoc table row heights       |
| `--atlas-hit-min`    | `22px` | Minimum pointer target         |

### Type

| Token              | Value  | Replaces            |
| ------------------ | ------ | ------------------- |
| `--atlas-font-2xs` | `10px` | Column labels, meta |
| `--atlas-font-xs`  | `11px` | Table body          |
| `--atlas-font-sm`  | `12px` | Form values         |
| `--atlas-font-md`  | `13px` | Dialog titles       |

### Shape and depth

| Token                    | Value                          | Replaces               |
| ------------------------ | ------------------------------ | ---------------------- |
| `--atlas-radius-control` | `4px`                          | Buttons, inputs, menus |
| `--atlas-radius-panel`   | `6px`                          | Dialogs, panels        |
| `--atlas-shadow-menu`    | `0 10px 24px rgb(0 0 0 / 45%)` | Menus, flyouts         |
| `--atlas-shadow-dialog`  | `0 16px 40px rgb(0 0 0 / 45%)` | Dialogs                |
| `--atlas-overlay`        | `rgb(0 0 0 / 45%)`             | Dialog scrim           |
| `--atlas-focus-ring`     | `var(--atlas-accent)`          | Focus outline color    |

## 4. ui-sdk token map

ui-sdk declares 18 design tokens and 11 icon tokens. The kit maps every design
token. The mapping goes under `[data-atlas-theme]`, so it wins over ui-sdk's
`:root` block: Atlas rules are unlayered, ui-sdk rules are inside
`@layer ui-sdk`.

| ui-sdk token              | Uses in `web.css` | Atlas value                                                |
| ------------------------- | ----------------- | ---------------------------------------------------------- |
| `--ui-background`         | 36                | `var(--atlas-bg)`                                          |
| `--ui-foreground`         | 46                | `var(--atlas-fg)`                                          |
| `--ui-muted`              | 25                | `var(--atlas-panel)`                                       |
| `--ui-muted-foreground`   | 42                | `var(--atlas-muted)`                                       |
| `--ui-border`             | 28                | `var(--atlas-border)`                                      |
| `--ui-input`              | 26                | `var(--atlas-border)`                                      |
| `--ui-primary`            | 21                | `var(--atlas-accent)`                                      |
| `--ui-primary-foreground` | 7                 | `var(--atlas-accent-fg)`                                   |
| `--ui-destructive`        | 17                | `var(--atlas-down)`                                        |
| `--ui-ring`               | 9                 | `color-mix(in srgb, var(--atlas-accent) 22%, transparent)` |
| `--ui-ring-border`        | 8                 | `var(--atlas-focus-ring)`                                  |
| `--ui-overlay`            | 1                 | `var(--atlas-overlay)`                                     |
| `--ui-shadow`             | 5                 | `var(--atlas-shadow-dialog)`                               |
| `--ui-radius`             | 67                | `var(--atlas-radius-control)`                              |
| `--ui-spacing`            | 174               | `4px` (unchanged)                                          |
| `--ui-font-size`          | 57                | `var(--atlas-font-sm)`                                     |
| `--ui-line-height`        | 4                 | `1.4`                                                      |
| `--ui-font-sans`          | 0                 | `var(--atlas-font)`                                        |
| `--ui-font-mono`          | 2                 | `ui-monospace, "SF Mono", Menlo, Consolas, monospace`      |

`--ui-font-sans` has no direct `var()` use. It is read by parts that inherit the
font, so keep the mapping.

### Icon tokens

The 11 `--ui-icon-*` tokens are black-stroke SVGs used as CSS masks. The mask
takes only the alpha channel, and the visible color comes from the part. They
are theme-safe. **Do not override them.**

### Component-local tokens

These appear only inside a component and are not part of the contract:
`--ui-icon`, `--ui-icon-size`, `--ui-grid-line`, `--ui-checker`,
`--ui-tree-indent`, `--ui-rating-direction`, `--ui-rating-color`.

## 5. Color scheme

ui-sdk defaults to `color-scheme: light dark`, so native controls follow the
operating system. Atlas must follow the chart instead.

```css
[data-atlas-theme] {
  color-scheme: dark;
}

[data-atlas-theme="light"] {
  color-scheme: light;
}
```

Without this rule, a light OS theme forces light native scrollbars and date
pickers into a dark chart page.

## 6. Rules

1. A new color is a new token. Do not write a literal outside this block.
2. A new size is a new token. Do not write `height: 27px`.
3. A component may add a local `--<component>-*` variable for a computed value,
   such as an anchor width. It must not add a global token.
4. The `--ui-*` map lives in one block in `ui.css`, next to the Atlas tokens. It
   does not get copied into kit components.
5. When a host token is available, prefer it. The current sampling exists
   because the host exposes almost nothing.
