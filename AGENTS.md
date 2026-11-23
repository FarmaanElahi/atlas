# AGENTS.md

This is a Chrome extension designed to add layers on top of the standard
TradingView Advanced Chart widget so broker charts can work more like
tradingview.com.

The extension is broker-neutral: any broker that embeds TradingView charts
should be able to integrate with it. The current development target is
`tv.dhan.co`.

Architecture and decisions: [docs/architecture.md](docs/architecture.md). API
contracts live under `docs/api/`; start with the
[Widget bar API](docs/api/widget-bar.md).

## Build

```bash
pnpm install
pnpm build        # production → bundle/ (Atlas)
pnpm build:dev    # development → dist/ (Atlas Dev)
pnpm dev          # dev watch → dist/ (Atlas Dev)
```

Load `bundle/` for production or `dist/` for development. They live in
different folders, so Chrome can load both side by side.

Reload the extension from `chrome://extensions` after a build.

## Code style

- Avoid defensive `typeof` checks for every value. Check only at boundaries where the shape is genuinely unknown, such as a host object that could be an object or a function.
- Trust types we control. Use `any` at unstable host boundaries when that is clearer than repeated guards and casts.
- Keep business checks separate from type checks. For example, "does this widget expose `widgetbar()`?" is a real condition; "is this object really an object?" usually is not.
- Do not poll with `setTimeout` or `setInterval`. Prefer `MutationObserver`, `ResizeObserver`, iframe `load`, `onChartReady`, and promises. A one-shot timer for a race guard is allowed only with a short comment and an `eslint-disable` justification.
- Write small comments where the code is non-obvious, hacky, or depends on host internals. Skip comments that merely restate the code.
- ESLint enforces provably unnecessary conditions and casts with `@typescript-eslint/no-unnecessary-condition` and `@typescript-eslint/no-unnecessary-type-assertion`.
- `no-empty` is enabled with `allowEmptyCatch: false`. Do not swallow errors in empty catch blocks.
- UI pages use Svelte 5. Do not use component `<style>` blocks; panels mount inside the chart iframe, so shared UI CSS is injected into the iframe instead.

## ui-sdk

Before using ui-sdk, follow the ui-sdk skill if it's installed, and read
`node_modules/@ui-sdk/svelte/docs/llms.txt`. To build a new component, also
search `node_modules/@ui-sdk/svelte/docs/core.md` by heading, and read
`rendering.md` next to it.

## Test data safety

- Never modify, clear, rename, or delete existing user or broker data while testing. This includes watchlists, symbols, combos, favorites, colors, and settings.
- For watchlist testing, create your own temporary watchlist with a unique test name. Add only the symbols needed for the test to that list.
- Perform all testing against the temporary watchlist. Do not test against, or open, an existing user list.
- Delete the temporary watchlist and its test symbols when the work is done. Do not leave test data behind.
- If reproducing a bug seems to require an existing list, stop and ask first. Do not use the list by default.

## Test

- Run `pnpm check` (typecheck + lint + format check) and `pnpm test`. The Husky pre-commit hook runs both.
- Use `pnpm format` to fix formatting.
- Every feature must be visually checked in Chrome using Chrome CDP. Do not rely on typecheck or build alone. See [Use Chrome CDP for visual testing](docs/testing/Use%20Chrome%20CDP%20for%20visual%20testing.md).
- Launch Chrome for Testing in headed mode, without `--no-sandbox`, so the user can complete broker login manually. Do not use headless mode for broker testing.
- When testing is complete, or the related PR/change is merged, close the CDP Chrome instance and delete the disposable `.chrome-profile-cft` test profile. Do not leave Chrome or a test profile behind. Keep it open only for an immediate follow-up, then clean up.

Do not claim a feature works unless it was actually checked in a loaded
extension.
