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

Each API has its own contract and decision record. This document only maps the
system and points to them.

| API        | Status            | Document                                    |
| ---------- | ----------------- | ------------------------------------------- |
| Widget bar | Internal v1       | [docs/api/widget-bar.md](api/widget-bar.md) |
| Watchlist  | Internal v1 (PR1) | [docs/api/watchlist.md](api/watchlist.md)   |
| Symbols    | Internal v1 (PR1) | [docs/api/symbols.md](api/symbols.md)       |

When adding an API, create one document under `docs/api/` and add one row here.

## Code layout

- `src/core/lib/` — non-UI classes and host adapters.
- `src/core/components/` — host-facing UI infrastructure.
- `src/core/pages/` — Svelte pages mounted in the widget bar.
- `src/main/` — MAIN-world boot.

## Runtime shape

```text
Broker page
│
├─ main.js — MAIN world, document_start
│  ├─ TradingView.widget capture
│  ├─ WidgetBar API (window.atlasWidgetBar)
│  ├─ Watchlist API (window.atlasWatchlist)
│  ├─ Symbols API (window.atlasSymbols)
│  └─ findWidgetBar / findWatchlist / findSymbols discovery
│
└─ chart iframe — same-origin
   └─ host widget bar
      ├─ host tabs and pages
      └─ Atlas tabs and page roots
```

The top-level page owns the APIs. The chart iframe owns the DOM. Same-origin
access and `findWidgetBar()` / `findWatchlist()` / `findSymbols()` connect the two.

## Shared constraints

- MAIN-world code must load at `document_start`, before the host constructs its
  chart.
- Frames are same-origin only; there is no cross-origin bridge.
- Host coordination is event-driven; no polling timers.
- Host-boundary values may use `any`; business checks stay separate.
- UI styles are injected into the chart iframe, not the top-level document.

## Where to look

- Widget-bar contract, lifecycle, and rationale:
  [docs/api/widget-bar.md](api/widget-bar.md)
- Repository instructions and commands: [AGENTS.md](../AGENTS.md)
