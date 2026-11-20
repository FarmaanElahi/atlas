# Atlas architecture

Atlas is a broker-neutral Chrome extension that adds layers to the standard
TradingView Advanced Chart widget. Dhan (`tv.dhan.co`) is the first host, but the
core targets the TradingView widget, not Dhan.

## Poltergeist architecture

Atlas inhabits the host chart without becoming the host.

The chart owns the page, iframe, widget bar, theme, and widget lifetime. Atlas
adds tabs and pages inside that existing structure. If the host widget bar is
absent, Atlas is inert. If the iframe disappears, Atlas does not rebuild it.

Four invariants:

1. Never remove, hide, or reorder host widgets.
2. React to the host lifecycle; do not own it.
3. Never create a widget bar or chart shell.
4. Mount in the host's realm and use its surfaces.

## API map

Each API has its own contract document. This document only maps the system and
points to them.

| API               | Status               | Document                                                  |
| ----------------- | -------------------- | --------------------------------------------------------- |
| Widget bar        | Internal v1          | [docs/api/widget-bar.md](api/widget-bar.md)               |
| Watchlist         | Internal v1          | [docs/api/watchlist.md](api/watchlist.md)                 |
| Symbols           | Internal v1          | [docs/api/symbols.md](api/symbols.md)                     |
| Platform Symbols  | Internal v1          | [docs/api/platform-symbols.md](api/platform-symbols.md)   |
| Quotes            | Internal v1 (PR2)    | [docs/api/quotes.md](api/quotes.md)                       |
| Storage           | Internal v1          | [docs/api/storage.md](api/storage.md)                     |
| Background bridge | Internal v1          | [docs/api/background-bridge.md](api/background-bridge.md) |
| Earnings          | Internal v1          | [docs/api/earnings.md](api/earnings.md)                   |
| ChartInk          | Internal v1          | [docs/api/chartink.md](api/chartink.md)                   |
| IPO               | Internal v1          | [docs/api/ipo.md](api/ipo.md)                             |
| Halal stocks      | Internal v1          | [docs/api/halal-stocks.md](api/halal-stocks.md)           |
| Indicators        | Internal v1          | [docs/api/indicators.md](api/indicators.md)               |
| Journal           | Internal v1 (PR1)    | [docs/api/journal.md](api/journal.md)                     |
| Backup            | Internal v1 (design) | [docs/api/backup.md](api/backup.md)                       |

When adding an API, create one document under `docs/api/` and add one row here.

## Runtime shape

```text
Broker page
│
├─ main.js — MAIN world, document_start
│  ├─ TradingView.widget capture
│  ├─ WidgetBar API (window.atlasWidgetBar)
│  ├─ Watchlist API (window.atlasWatchlist)
│  ├─ ChartInk API (window.atlasChartInk)
│  ├─ IPO API (window.atlasIpo)
│  ├─ Halal stocks API (window.atlasHalalStocks)
│  ├─ Earnings API (window.atlasEarnings)
│  ├─ Symbols API (window.atlasSymbols)
│  ├─ Platform Symbols API (window.atlasPlatformSymbols)
│  ├─ Storage API (window.atlasStorage)
│  ├─ Journal API (window.atlasJournal)
│  ├─ Backup API (window.atlasBackup)
│  ├─ Indicator getter injection
│  └─ findWidgetBar discovery
│
├─ content.js — isolated world, document_start
│  ├─ page bridge for chrome.storage.local and the legacy sync migration
│  ├─ ChartInk bridge → background service worker
│  ├─ IPO bridge → background service worker
│  ├─ Halal stocks bridge → background service worker
│  ├─ earnings bridge → background service worker
│  └─ backup bridge → background service worker
│
├─ background.js — extension service worker
│  ├─ background action router
│  ├─ ChartInk page/process fetcher (stateless)
│  ├─ IPO scanner fetcher (stateless)
│  ├─ Halal status fetcher (stateless)
│  ├─ NSE fetch, cache, and refresh alarm
│  └─ Google Drive backup (OAuth, schedule, retention)
│
└─ chart iframe — same-origin
   └─ host widget bar
      ├─ host tabs and pages
      └─ Atlas tabs and page roots
         ├─ Watchlist page
         ├─ Earnings page
         ├─ ChartInk page
         ├─ IPO page
         ├─ Journal page
         ├─ Backup page
         ├─ Migration page (temporary)
         └─ Indicators editor
```

The top-level page owns the APIs. The chart iframe owns the DOM. Same-origin
access and `findWidgetBar()` connect the two.

## Shared constraints

- MAIN-world code must load at `document_start`, before the host constructs its
  chart.
- Frames are same-origin only; there is no cross-origin bridge.
- MAIN-world code has no extension APIs; extension storage and background HTTP
  go through the isolated content-script bridge.
- Cross-origin HTTP belongs to the extension service worker. The page and
  content script never fetch NSE directly.
- All Atlas data lives in `chrome.storage.local` after the one-click migration:
  journal ledgers under `atlas.journal.v2.*`, and the former sync keys alongside
  them. No trade or execution row is written to the broker page's origin or to
  disk outside extension storage. Google Drive holds a backup bundle, not a live
  copy.
- Host coordination is event-driven; no polling timers. One-shot timers are
  limited to named timeout, debounce, or transient-UI duties, never as a race
  workaround.
- ChartInk results are volatile. The page owns their 60-second refresh while it
  is active and visible; no result is written to extension storage, and no
  background alarm refreshes a scanner.
- Host-boundary values may use `any`; business checks stay separate.
- Reactive page state must be snapshotted before it crosses the page bridge. A
  proxy is not structured-cloneable.
- The page bridge reserves `id` for request correlation. Feature payloads must
  use another field name, or the bridge overwrites it.
- UI styles are injected into the chart iframe, not the top-level document.

## Where to look

- Widget-bar contract, lifecycle, and rationale:
  [docs/api/widget-bar.md](api/widget-bar.md)
- Watchlist contract and host-list behavior:
  [docs/api/watchlist.md](api/watchlist.md)
- Watchlist ownership, caches, and subscription lifecycle:
  [docs/architecture/watchlist-state.md](architecture/watchlist-state.md)
- Symbols contract and host symbol resolution:
  [docs/api/symbols.md](api/symbols.md)
- Platform symbol translation:
  [docs/api/platform-symbols.md](api/platform-symbols.md)
- Shared page/background bridge:
  [docs/api/background-bridge.md](api/background-bridge.md)
- Earnings calendar contract and cache:
  [docs/api/earnings.md](api/earnings.md)
- ChartInk scans, groups, and volatile results:
  [docs/api/chartink.md](api/chartink.md)
- IPO screener and listing-age window:
  [docs/api/ipo.md](api/ipo.md)
- Halal stock status API:
  [docs/api/halal-stocks.md](api/halal-stocks.md)
- Indicator authoring, storage, and injection contract:
  [docs/api/indicators.md](api/indicators.md)
- Journal contract, ingestion, and matching:
  [docs/api/journal.md](api/journal.md)
- Journal ownership, derivation, and flat-to-flat grouping:
  [docs/architecture/journal-state.md](architecture/journal-state.md)
- Backup bundle, schedule, retention, and restore:
  [docs/architecture/backup-state.md](architecture/backup-state.md)
- Backup contract and page actions:
  [docs/api/backup.md](api/backup.md)
- Storage bridge, the local default, and the migration marker:
  [docs/api/storage.md](api/storage.md)
- Repository instructions and commands: [AGENTS.md](../AGENTS.md)
