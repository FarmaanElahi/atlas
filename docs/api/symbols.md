# Symbols API

Status: **internal v1 (PR1), search added in PR4**

Code: `src/core/lib/symbols/symbols.ts`, `types/chart.d.ts`.

Related: [Watchlist API](watchlist.md), [Platform Symbols API](platform-symbols.md),
[Atlas architecture](../architecture.md).

## Purpose

The Symbols API resolves host symbol IDs by forwarding the host datafeed's
standard `SymbolInfo` to the consumer. It does not map the result into a custom
shape. The Watchlist, Quotes (PR2), and Search (PR4) use the same path.

It is a `SymbolsApi` class instance at `window.atlasSymbols`, injected once the
chart widget is ready.

## Host assumptions

- The host chart exposes its datafeed at `widget._options.datafeed` with
  `resolveSymbol`.
- The stored symbol is a host symbol ID, not a display ticker.
- `symbolInfo.name` is the visible short name.
- `symbolInfo.ticker` is the canonical key for data and quote requests; it falls
  back to `symbolInfo.name` when omitted.
- `symbolInfo.logo_urls` supplies the logo when present. The first URL is used.

## Contract

| Method                            | Behavior                                                                         |
| --------------------------------- | -------------------------------------------------------------------------------- |
| `resolve(symbol)`                 | Resolve one host symbol ID. Returns the host `SymbolInfo`, or `null` on failure. |
| `search(query, exchange?, type?)` | Search the host datafeed. Returns the host `SearchSymbolResultItem[]`.           |

`SymbolInfo` is the standard TradingView shape. The fields used by PR1 are:

```ts
{
  name: string;
  ticker?: string;
  description?: string;
  logo_urls?: string[];
}
```

The original object is passed through unchanged; `name`, `ticker`, `description`,
and `logo_urls` keep their standard meanings.

## Failure behavior

A symbol-level failure rejects. The Watchlist catches the rejection and renders
the raw host symbol as plain text, with no logo and no quote. It does not drop
the row or show an error state.

## Search

`search` wraps the host datafeed's `searchSymbols` and returns its standard result
array unchanged. Callers should use the result `ticker` (falling back to
`symbol`) as the watchlist host symbol ID when adding a result to a list. The
host result also carries `exchange`, `inst`, and `logo_urls`; the Platform
Symbols API uses those fields for exact matching.

Search has no Atlas-side debounce, cache, or request queue; the add-symbol UI
debounces autocomplete input.

## Caching

The host datafeed owns resolution caching and batching. The Symbols API keeps
no second cache and does not deduplicate keys; it is a thin per-symbol proxy.
Re-resolving a symbol asks the host again.

The host contract requires `resolveSymbol` to call one of its callbacks. If a host
never calls back, the resolve remains pending; there is no timer fallback.

## Non-goals for PR1

- Quote data (PR2).
- A second symbol master or logo service; the host datafeed is the source.
- Platform-level symbol translation; that is the separate
  [Platform Symbols API](platform-symbols.md).
