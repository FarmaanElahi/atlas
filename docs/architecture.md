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

| API        | Status            | Document                                    |
| ---------- | ----------------- | ------------------------------------------- |
| Widget bar | Internal v1       | [docs/api/widget-bar.md](api/widget-bar.md) |
| Watchlist  | Internal v1       | [docs/api/watchlist.md](api/watchlist.md)   |
| Symbols    | Internal v1       | [docs/api/symbols.md](api/symbols.md)       |
| Quotes     | Internal v1 (PR2) | [docs/api/quotes.md](api/quotes.md)         |
| Storage    | Internal v1       | [docs/api/storage.md](api/storage.md)       |
| Indicators | Internal v1       | [docs/api/indicators.md](api/indicators.md) |

When adding an API, create one document under `docs/api/` and add one row here.

## Runtime shape

```text
Broker page
│
├─ main.js — MAIN world, document_start
│  ├─ TradingView.widget capture
│  ├─ WidgetBar API (window.atlasWidgetBar)
│  ├─ Watchlist API (window.atlasWatchlist)
│  ├─ Symbols API (window.atlasSymbols)
│  ├─ Storage API (window.atlasStorage)
│  ├─ Indicator getter injection
│  └─ findWidgetBar discovery
│
├─ content.js — isolated world, document_start
│  └─ chrome.storage.sync bridge for window.atlasStorage
│
└─ chart iframe — same-origin
   └─ host widget bar
      ├─ host tabs and pages
      └─ Atlas tabs and page roots
         ├─ Watchlist page
         └─ Indicators editor
```

The top-level page owns the APIs. The chart iframe owns the DOM. Same-origin
access and `findWidgetBar()` connect the two.

## Shared constraints

- MAIN-world code must load at `document_start`, before the host constructs its
  chart.
- Frames are same-origin only; there is no cross-origin bridge.
- MAIN-world code has no extension APIs; extension storage goes through the
  isolated content-script bridge.
- Host coordination is event-driven; no polling timers.
- Host-boundary values may use `any`; business checks stay separate.
- UI styles are injected into the chart iframe, not the top-level document.

## Where to look

- Widget-bar contract, lifecycle, and rationale:
  [docs/api/widget-bar.md](api/widget-bar.md)
- Watchlist contract and host-list behavior:
  [docs/api/watchlist.md](api/watchlist.md)
- Symbols contract and host symbol resolution:
  [docs/api/symbols.md](api/symbols.md)
- Indicator authoring, storage, and injection contract:
  [docs/api/indicators.md](api/indicators.md)
- Storage bridge and `chrome.storage.sync` contract:
  [docs/api/storage.md](api/storage.md)
- Repository instructions and commands: [AGENTS.md](../AGENTS.md)
