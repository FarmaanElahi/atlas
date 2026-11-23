# Migration plan

Status: **draft, pending approval.** No page moves until G0 passes.

## 1. Risks

| ID  | Risk                                                                                        | Gate        |
| --- | ------------------------------------------------------------------------------------------- | ----------- |
| R1  | ui-sdk injects CSS at runtime. A strict CSP in the chart iframe could block it.             | G0          |
| R2  | ui-sdk defaults to the OS theme. The chart has its own theme.                               | G0, G1      |
| R3  | Without Tailwind preflight, host CSS can reach bare `<button>` and `<input>` parts.         | G0          |
| R4  | `light-dark()` needs Chrome 123. The manifest declares 119.                                 | G1          |
| R5  | Bundle size. `main.js` is 970 kB today; the ui-sdk stylesheet adds 81 kB raw, 10.5 kB gzip. | G0          |
| R6  | ui-sdk is `0.1.0-beta.13` and may change.                                                   | G5          |
| R7  | Popups use the top layer of the iframe document. Focus must return across the widget bar.   | G0          |
| R8  | Testing can touch broker watchlists.                                                        | Every phase |

R1 detail: with no `meta[csp-nonce]`, ui-sdk uses `adoptedStyleSheets`, which CSP
does not block. If a nonce is present, it appends a `<style nonce>`. Verify by
opening a dialog in the real chart and checking the computed style.

R4 detail: pick one. Raise the manifest to 123, or add an
`@supports not (color: light-dark(red, red))` fallback. Do not ship both.

## 2. Gates

### G0 — Spike

Prove the three runtime risks before any kit work.

Scope: exactly two controls.

1. One `Dropdown` in menu mode on the watchlist row.
2. One `Dialog` for "create list".

Acceptance:

- Opens inside the chart iframe, above the widget panel.
- Escape closes. Outside click closes. Focus returns to the trigger.
- Arrow keys, Home, End, and typeahead work in the menu.
- The dialog traps Tab.
- Colors follow `data-atlas-theme`, not the OS theme.
- No console errors and no CSP violations.
- `pnpm check`, `pnpm test`, `pnpm build` pass.
- Screenshots in both themes under `docs/ui/shots/g0/`.

If CSS injection fails, stop and report. The fallback is `@ui-sdk/web` with
hand-written CSS, which is more work and needs a new decision.

### G1 — Foundations

Add the token block, the `--ui-*` map, and `color-scheme`. Resolve R4.

### G2 — Components

Use the ui-sdk parts directly in pages. Build only the Atlas-owned behavior
components in [components.md](components.md): `DataTable`, `CodeEditor`,
`SymbolSearch`, and the chart atoms.

### G3 — Pages

One page per commit, in the order below.

### G4 — Deletion

Delete each page's CSS in the same commit as its last call site. Target:
`ui.css` under 1,500 lines.

### G5 — Enforcement

Add `scripts/check-ui.mjs` to `pnpm check`:

```text
src/core/pages/**      no <button> <input> <select> <textarea>
src/core/pages/**      no role="menu|menuitem|dialog|tab|listbox|option|combobox"
src/core/pages/**      no import from @ui-sdk
src/core/**/*.svelte   no <style> block
ui.css                 no color literal outside the token block
ui.css                 no !important
```

A grep gate is enough at first. Replace it with an ESLint rule only if it proves
too coarse.

## 3. Order

| Order | Page       | Elements | Why here                                                       |
| ----- | ---------- | -------- | -------------------------------------------------------------- |
| 0     | Spike      | 2        | Proves the runtime.                                            |
| 1     | Watchlist  | 69       | Largest reuse. Already has a native dialog to compare against. |
| 2     | Journal    | 92       | Largest page. Exercises Dialog, Field, Tabs, and Stat hardest. |
| 3     | ChartInk   | 42       | Tables and inline forms. Reuses Watchlist learnings.           |
| 4     | Earnings   | 15       | Mostly table deletion. Its menu is the keyboard reference.     |
| 5     | IPO        | 16       | Small table page.                                              |
| 6     | Indicators | 24       | Code editor boundary.                                          |
| 7     | Backup     | 23       | Small and isolated. Good final proof.                          |
| 8     | Shell      | 2        | Decide the host tab clone last.                                |

## 4. Per-page change

| Page       | Becomes                                                                                                                                                    | Deletes                                                                                                                 |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Watchlist  | Page, Toolbar, Button, Field, Input, Dropdown, Dialog, Table, Badge, EmptyState, Avatar, ToneValue, ColorRibbon, ColorSwatch, HalalStatusDot, EarningsFlag | `.atlas-watchlist__*`, `.atlas-symbol-color-ribbon*`, `.atlas-color-ribbon`, `.atlas-halal-dot`, `.atlas-earnings-flag` |
| Journal    | Page, Section, Toolbar, Button, Field, Input, Dropdown, Dialog, Table, Tabs, Disclosure, Stat, Badge, ToneValue, EmptyState, Alert, Avatar, SymbolAvatar   | `.atlas-journal__*`, `.atlas-capital__*`                                                                                |
| ChartInk   | Page, Toolbar, Button, Field, Input, Dropdown, Dialog, Table, Badge, EmptyState, Alert, Toast, Avatar, ToneValue, ColorSwatch                              | `.atlas-chartink__*`                                                                                                    |
| Earnings   | Page, Toolbar, Button, Input, Dropdown, Table, Disclosure, Badge, ToneValue, EmptyState, Toast, Avatar, HalalStatusDot                                     | `.atlas-earnings__*`                                                                                                    |
| IPO        | Page, Toolbar, Button, Dropdown, Table, Badge, ToneValue, EmptyState, Toast, Avatar                                                                        | `.atlas-ipo__*`                                                                                                         |
| Indicators | Page, Toolbar, Button, Dropdown, Input, Kbd, Alert, CodeEditor                                                                                             | `.atlas-indicators`, `.atlas-pine-*`                                                                                    |
| Backup     | Page, Section, Button, Field, Choice, Dialog, Alert, Stat, EmptyState                                                                                      | `.atlas-backup__*`                                                                                                      |
| Shell      | Page; Tabs only if we stop cloning the host tab                                                                                                            | none                                                                                                                    |

After all pages: delete the 15 journal classes that no markup uses, and the
watchlist classes borrowed by Backup, ChartInk, and IPO.

## 5. Open decisions

| #   | Decision                                                                                                                                                                            | Blocks             |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| 1   | Shell: keep cloning the host tab button, or render our own `Tabs`?                                                                                                                  | Shell migration    |
| 2   | Journal types: `TradePage.trades` is `Trade[]` in `types.ts` but `JournalTrades` reads `TradeSummary[]`. `TradeTotals` has 5 fields in one file and 7 in another. Which is correct? | Journal table      |
| 3   | Journal row navigation: `navigateTableRows` is not imported. Bug or deliberate?                                                                                                     | Journal table      |
| 4   | ChartInk `data-layout` is computed with no CSS. Add the rules or remove it?                                                                                                         | ChartInk           |
| 5   | IPO has no logo lookup. Add one for consistency?                                                                                                                                    | IPO                |
| 6   | Import progress: a `Progress` bar, or are counts enough?                                                                                                                            | Journal import     |
| 7   | Import errors are unreachable today. Add a detail view or drop the count?                                                                                                           | Journal executions |
| 8   | Chrome 123 minimum: raise the manifest, or add a `light-dark()` fallback?                                                                                                           | G1                 |

Decisions 1–3 block the first two pages. Decisions 4–7 can wait until their
page. Decision 8 blocks G1.

## 6. Commit rules

1. One page per commit.
2. The commit deletes that page's CSS.
3. The commit updates the status board in [inventory.md](inventory.md).
4. Before and after screenshots, both themes.
5. No token added for one page.
6. The page keeps its `window.atlas*` data contract. The UI changes, not the
   data flow.

## 7. Rollback

Every phase is its own commit series. A page can be reverted alone. The kit and
tokens are additive, so a reverted page still builds.

The one-way door is the token block. Once pages depend on `--atlas-control-*`,
reverting tokens breaks them. Land tokens first and do not change values without
a visual check.
