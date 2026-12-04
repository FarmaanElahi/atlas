# Atlas

[![CI](https://github.com/FarmaanElahi/atlas/actions/workflows/ci.yml/badge.svg)](https://github.com/FarmaanElahi/atlas/actions/workflows/ci.yml)
![Chrome 119+](https://img.shields.io/badge/Chrome-119%2B-4285F4?logo=googlechrome&logoColor=white)
![Version 0.1.0](https://img.shields.io/badge/version-0.1.0-blue)

**Chart-side toolkit for broker TradingView charts.**

Atlas is a broker-neutral Chrome extension that adds layers on top of the standard
TradingView Advanced Chart widget. It gives broker charts the kind of workspace
you get on tradingview.com — watchlists, scanners, earnings, IPOs, a trading
journal, cloud backup, and custom indicators — without taking over the chart.

The first host is [Dhan](https://tv.dhan.co) (`tv.dhan.co`), but the core targets
the TradingView widget rather than Dhan. Any broker that embeds the same widget
can integrate with Atlas.

## Why Atlas

Broker charts embed the TradingView chart, not the full TradingView workspace.
Atlas fills that gap from inside the broker page:

- **It inhabits the host.** Atlas adds tabs and pages to the existing widget bar.
  It never removes, hides, reorders, or rebuilds host widgets.
- **It reacts to the host lifecycle.** If there is no widget bar, Atlas is inert.
  If the chart iframe goes away, Atlas does not recreate it.
- **It keeps data local.** All Atlas state lives in `chrome.storage.local`.
  Google Drive is an optional, one-way backup target, not a sync peer.
- **It does not poll the host.** Host coordination is event-driven:
  `MutationObserver`, `ResizeObserver`, iframe `load`, `onChartReady`, and
  promises.

## Features

Atlas adds seven pages to the host widget bar, plus a command palette.

| Page           | What it does                                                                                                                                  |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| **Watchlist**  | Mirrors the host watchlist and adds Atlas combo lists, favorites, sections, per-symbol colors, live quotes, and open-range badges.            |
| **Earnings**   | Lists NSE board-meeting results for the recent past and the next 45 days, with scheduled and announced states, search, and chart sync.        |
| **ChartInk**   | Renders saved scans from [chartink.com](https://chartink.com), refreshes them while visible, and lets you open a result on the chart.         |
| **IPO**        | Lists Indian stocks that have started trading inside a selected lookback window, based on their first TradingView bar.                        |
| **Journal**    | A broker-agnostic trading journal with manual trades, broker fills, FIFO/LIFO/WAVG matching, capital ledger, NAV/TWR/XIRR, and chart markers. |
| **Backup**     | Backs up the whole Atlas state to Google Drive's app data folder, with a manual restore and pre-restore snapshots.                            |
| **Indicators** | Write and store Pine JS indicators in a CodeMirror editor, then register them with the host chart's Indicators dialog.                        |

Press `Cmd/Ctrl+K` anywhere in the chart to open the command palette and switch
pages.

### Watchlist

The Watchlist is the unified surface for the host's native lists and Atlas-only
combo lists. It adds favorite pins, collapsible sections, list colors, symbol
search, horizontal color ribbons, live quotes from the host datafeed, and
`O=H` / `O=L` / `O=H=L` open-range badges. Column widths and visibility are
persisted and fitted to the width of the widget bar.

### Earnings

The Earnings page uses NSE board-meeting filings, not estimates. Each row is
either **scheduled** (the meeting is filed but results are not) or **announced**
(results are filed, with the filing time). The page supports search, grouped
date sections, keyboard navigation, and selecting a row on the chart. NSE is
fetched and cached by the background service worker, never by the page.

### ChartInk

ChartInk renders scans defined on chartink.com. ChartInk owns the scan
definition, columns, and result order; Atlas persists only the user's scan
references and preferences. Results are volatile: the page refreshes them every
60 seconds while it is active and visible, and no result is written to extension
storage. Rows can be opened on the chart and show open-range badges backed by
scan OHLC values or live quotes.

### IPO

The IPO page uses the TradingView scanner to find Indian stocks whose first
TradingView bar falls inside the selected lookback window. Upcoming IPOs without
a first bar are excluded. Rows are sortable and can be selected on the chart.

### Journal

The Journal records what the trader decided to do. A trade is the primitive:
one position, long or short, opened by entries and closed by exits. Trades can
be written by hand, and broker fills can be imported as evidence. Broker fills
are grouped into trades on every read — the projection is never stored as
trades.

- Manual trades and overrides are authored and kept.
- Executions are immutable broker fills, grouped by order.
- Matching policies are FIFO, LIFO, and weighted average.
- A capital ledger tracks deposits, withdrawals, fees, and charges.
- Performance is reported with NAV unitization, TWR, XIRR, max drawdown, and
  allocation, alongside gross/net P&L, win rate, and R multiples.
- Selecting a trade or fill draws its entry and exit markers on the chart.
- The current import adapter reads Zerodha Console tradebooks; broker accounts
  can be labeled Zerodha, Dhan, Upstox, Angel One, or Other.

The journal needs no broker login, instrument master, or network call.

### Backup

Backup uploads a whole-state bundle to Google Drive's `appDataFolder`. The
service worker owns the loop: OAuth token, schedule, upload, retention, and
restore. Backup can run daily or manually, and restore is always explicit. A
restore downloads and validates the bundle, takes a pre-restore backup, and
aborts if that backup cannot upload. There is no continuous sync, merge, or
conflict resolution.

### Indicators

The Indicators page lets you write a Pine JS `createStudy` definition, save it
locally, and enable it for the chart. Saving does not add the study to the
current chart; enabled scripts appear in the host Indicators dialog, and studies
already in a saved layout restore on the next load. Atlas also paints text
labels that studies emit through the chart's `study_graphics` channel.

### Halal stock status

A Halal Stock API is available at `window.atlasHalalStocks`. It answers
`halal`, `non-halal`, or `unverified` for a symbol, with the verifying agency
and source. It does not render UI yet; the Watchlist can consume it later.

## How it works

Atlas runs in three worlds and mounts its pages inside the chart iframe.

```text
tv.dhan.co page
│
├─ main.js — MAIN world, document_start
│  ├─ Captures TradingView.widget
│  ├─ Installs the Atlas page APIs on window
│  ├─ Injects custom-indicator getters and label rendering
│  └─ Finds the host widget bar
│
├─ content.js — isolated world, document_start
│  ├─ Bridges page requests to chrome.storage.local
│  └─ Bridges feature requests to the service worker
│
├─ background.js — extension service worker
│  ├─ Routes background actions
│  ├─ Fetches and caches NSE earnings
│  ├─ Fetches ChartInk scans, IPO data, and halal status
│  └─ Runs Google Drive backup
│
└─ chart iframe — same-origin
   └─ host widget bar
      ├─ host tabs and pages
      └─ Atlas tabs and pages
```

The top-level page owns the APIs. The chart iframe owns the DOM. Same-origin
access and `findWidgetBar()` connect the two.

Read [docs/architecture.md](docs/architecture.md) for the full architecture,
invariants, and API map.

## Install

### From a release

Every push to `main` publishes an alpha build on the
[Releases page](https://github.com/FarmaanElahi/atlas/releases).

1. Download the latest `atlas-v0.1.0-alpha.<build>.zip`.
2. Unzip it to a folder you keep.
3. Open `chrome://extensions` and enable **Developer mode**.
4. Choose **Load unpacked** and select the unzipped folder.
5. Open [tv.dhan.co](https://tv.dhan.co) and log in to your broker normally.

Atlas never handles broker credentials, OTPs, or orders. If the broker page is
logged out, log in yourself in the same browser.

### From source

Requirements:

- Node.js 22 or newer
- pnpm 9.10 (`corepack enable` will fetch the pinned version)
- Chrome 119 or newer

```bash
git clone git@github.com:FarmaanElahi/atlas.git
cd atlas
pnpm install
pnpm build
```

Then load `bundle/` from `chrome://extensions` → **Load unpacked**.

For development, `pnpm dev` builds to `dist/` with source maps and a watch.
`bundle/` and `dist/` are separate folders, so Chrome can load **Atlas** and
**Atlas Dev** side by side.

## Development

| Command             | What it does                                                    |
| ------------------- | --------------------------------------------------------------- |
| `pnpm install`      | Install dependencies and set up Husky hooks.                    |
| `pnpm dev`          | Watch build for development → `dist/` (loads as **Atlas Dev**). |
| `pnpm build:dev`    | One development build → `dist/`.                                |
| `pnpm build`        | Production build → `bundle/` (loads as **Atlas**).              |
| `pnpm typecheck`    | `tsc --noEmit` plus `svelte-check`.                             |
| `pnpm lint`         | ESLint.                                                         |
| `pnpm format`       | Prettier write.                                                 |
| `pnpm format:check` | Prettier check.                                                 |
| `pnpm check`        | Typecheck, lint, and format check.                              |
| `pnpm test`         | Vitest unit tests in jsdom.                                     |

After a build, reload the extension from `chrome://extensions`, then reload the
broker tab. Content scripts do not update in already-open tabs.

The Vite build produces four artifacts:

- `content.js` — isolated-world content script
- `main.js` — MAIN-world content script
- `background.js` — service worker
- `manifest.json` — copied from `public/` and renamed for dev builds

`main.js` and `background.js` are separate IIFE builds because each runs in a
different world with different globals. The build also escapes every non-ASCII
character in emitted chunks, because Chrome's content-script loader rejects some
code points that CodeMirror emits.

## Project layout

```text
src/
  main/          MAIN-world entry: widget capture, API installation
  content/       Isolated-world bridges to storage and the service worker
  background/    Service worker: fetchers, caches, alarms, Drive backup
  core/
    components/  Shared UI, widget bar, chart atoms
    lib/         Feature APIs, parsers, stores, journal engine
    pages/       Svelte pages mounted inside the widget bar
  test/          Vitest setup
types/           Host chart, global, and asset type declarations
public/          Static extension files (manifest.json)
docs/            Architecture, API contracts, UI system, testing guides
```

## Data and privacy

- All Atlas state lives in `chrome.storage.local`, under `atlas.*` keys. Journal
  data uses `atlas.journal.v2.*`; indicators use `atlas.indicators.v1`.
- No trade, execution, or watchlist row is written to the broker page's origin
  or to disk outside extension storage.
- Cross-origin HTTP belongs to the service worker. The page and content script
  never fetch external data directly.
- Network hosts declared in the manifest:
  - NSE (`nseindia.com`, `nseindia.in`) for earnings
  - `chartink.com` for scans
  - `scanner.tradingview.com` for IPO data
  - Zamzam Capital's feed for halal status
  - Google APIs for Drive backup
- Google Drive backup is opt-in. The extension asks for the
  `drive.appdata` scope and stores its bundle in an app-private folder. Nothing
  connects on install.

## Documentation

### Architecture and contracts

| Document                                             | Contents                                            |
| ---------------------------------------------------- | --------------------------------------------------- |
| [Architecture](docs/architecture.md)                 | System map, invariants, runtime shape, API index    |
| [Widget bar API](docs/api/widget-bar.md)             | Host tabs, pages, lifecycle, and rationale          |
| [Watchlist API](docs/api/watchlist.md)               | Host lists, combos, favorites, and unified reads    |
| [Symbols API](docs/api/symbols.md)                   | Host symbol resolution through the datafeed         |
| [Platform Symbols API](docs/api/platform-symbols.md) | Platform symbol ↔ host symbol translation           |
| [Quotes API](docs/api/quotes.md)                     | Reference-counted quote subscriptions               |
| [Storage API](docs/api/storage.md)                   | Key-value layer over `chrome.storage.local`         |
| [Background bridge](docs/api/background-bridge.md)   | Page ↔ content ↔ service-worker transport           |
| [Earnings API](docs/api/earnings.md)                 | NSE fetch, cache, alarm, and page lifecycle         |
| [ChartInk API](docs/api/chartink.md)                 | Saved scans, parsing, and volatile results          |
| [IPO API](docs/api/ipo.md)                           | Scanner request, normalization, and lookback ranges |
| [Halal stocks API](docs/api/halal-stocks.md)         | Status lookup, sources, and fallback rules          |
| [Indicators API](docs/api/indicators.md)             | Script storage, compilation, injection, and labels  |
| [Journal API](docs/api/journal.md)                   | Trades, fills, matching, capital, and performance   |
| [Backup API](docs/api/backup.md)                     | Drive OAuth, schedule, retention, and restore       |

### State and calculation design

| Document                                                          | Contents                                         |
| ----------------------------------------------------------------- | ------------------------------------------------ |
| [Watchlist state](docs/architecture/watchlist-state.md)           | Ownership model and subscription lifecycle       |
| [Journal state](docs/architecture/journal-state.md)               | Stored vs. derived data, accounts, and grouping  |
| [Journal capital](docs/architecture/journal-capital.md)           | Capital ledger, NAV unitization, TWR, and XIRR   |
| [Journal calculations](docs/architecture/journal-calculations.md) | Every displayed metric mapped to a pure function |
| [Backup state](docs/architecture/backup-state.md)                 | Bundle format, schedule, retention, and restore  |

### UI

| Document                              | Contents                                           |
| ------------------------------------- | -------------------------------------------------- |
| [Design system](docs/ui/README.md)    | Rules, ownership, and styling approach             |
| [Components](docs/ui/components.md)   | Component catalog and variants                     |
| [Tokens](docs/ui/tokens.md)           | `--atlas-*` token contract and the `--ui-*` map    |
| [ui-sdk map](docs/ui/ui-sdk-map.md)   | Every ui-sdk component and its verdict             |
| [Inventory](docs/ui/inventory.md)     | Current pages and what they become                 |
| [Migration status](docs/ui/status.md) | Completed migrations, visual checks, known defects |
| [Plan](docs/ui/plan.md)               | Risks, gates, order, and per-page changes          |

### Testing and plans

| Document                                                                                         | Contents                                |
| ------------------------------------------------------------------------------------------------ | --------------------------------------- |
| [Use Chrome CDP for visual testing](docs/testing/Use%20Chrome%20CDP%20for%20visual%20testing.md) | Build, launch, screenshot, and clean up |
| [Indicator tables plan](docs/plans/indicator-tables.md)                                          | Draft design for study-authored tables  |
| [AGENTS.md](AGENTS.md)                                                                           | Repository instructions and commands    |

## Testing and quality

- `pnpm check` must pass: TypeScript, `svelte-check`, ESLint, and Prettier.
- `pnpm test` runs the Vitest suite in jsdom. Page logic, tables, dialogs,
  journal calculations, parsers, and stores have unit coverage.
- Husky runs `pnpm check` and `pnpm test` before each commit.
- CI runs check, test, and build on every pull request and push to `main`. A
  successful `main` build is packaged and published as an alpha prerelease.

Typecheck and build only prove that the code compiles. Every feature must also be
exercised in a real Chrome instance and checked visually through Chrome DevTools
Protocol. Follow
[Use Chrome CDP for visual testing](docs/testing/Use%20Chrome%20CDP%20for%20visual%20testing.md).

## Contributing

1. Read [AGENTS.md](AGENTS.md) for repository rules and commands.
2. Create a branch and use conventional commit scopes, for example
   `feat(watchlist): add open-range badges` or `fix(chartink): request configured columns`.
3. Add or update tests for behavior changes.
4. Run `pnpm check` and `pnpm test`.
5. Check the feature live in Chrome, in the chart iframe, in both themes, and
   include the result and any limitations in the pull request.
6. Open a pull request against `main`.

### Test data safety

Never modify, clear, rename, or delete existing user or broker data while
testing. For watchlist work, create a temporary list with a unique test name,
add only the symbols you need, and delete it when finished. If a bug seems to
require an existing list, stop and ask first.

## Status

Atlas is at `0.1.0` and under active development.

- `tv.dhan.co` is the only implemented host. The core is broker-neutral, but
  another broker needs its own content-script match and host verification.
- The `window.atlas*` APIs are internal. Their contracts are documented but not
  versioned for third-party use.
- APIs marked **PR1**, **PR2**, or **design** in the
  [architecture map](docs/architecture.md) are partially implemented.
- Alpha builds are published from `main`; there is no stable release yet.

## Disclaimer

Atlas is an independent project. It is not affiliated with TradingView, Dhan,
ChartInk, NSE, or Zamzam Capital. It is a charting, research, and journaling
tool, not investment advice. It does not place orders or manage broker
credentials. Trading involves risk.
