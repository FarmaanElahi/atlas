# AGENTS.md

This is a Chrome extension designed to add layers on top of the standard
TradingView Advanced Chart widget so broker charts can work more like
tradingview.com.

The extension is broker-neutral: any broker that embeds TradingView charts
should be able to integrate with it. The current development target is
`tv.dhan.co`.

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

## Test

- Run `pnpm typecheck`.
- Run `pnpm test` when tests exist.
- Every feature must be visually checked in Chrome using Chrome CDP. Do not
  rely on typecheck or build alone.

See [Use Chrome CDP for visual testing](docs/testing/Use%20Chrome%20CDP%20for%20visual%20testing.md).

Do not claim a feature works unless it was actually checked in a loaded
extension.
