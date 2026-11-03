# Symbols API

Status: **internal v1; search added later**

Code: `src/core/lib/symbols/symbols.ts`,
`src/core/lib/symbols/symbol-cache.ts`, `types/chart.d.ts`.

Related: [Watchlist API](watchlist.md), [Platform Symbols API](platform-symbols.md),
[Watchlist state](../architecture/watchlist-state.md),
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

## Shared SymbolCache

Code: `src/core/lib/symbols/symbol-cache.ts`.

```ts
get(symbol: string): SymbolInfo | null;
resolve(symbol: string): Promise<SymbolInfo | null>;
```

- The cache key trims surrounding whitespace and lowercases the symbol. Host
  events that change only display casing therefore keep the same resolved info.
- Concurrent `resolve` calls for one symbol share one host request.
- Successful resolutions and failures are both cached. A failure resolves to
  `null` and is not retried on every row remount.
- `get` returns the cached result synchronously, so rows can paint resolved names
  and logos on their first render.
- A page-level batch resolves every non-section symbol before the initial row
  render. Failed symbols still render with the raw host ID; no row is removed.

## Failure behavior

A symbol-level failure rejects at the `SymbolsApi` boundary. The shared cache
converts that rejection into a cached `null` outcome. The watchlist keeps the row
and renders the raw host symbol with no logo and no quote. It does not drop the
row, retry in a loop, or show a page-level error.

## Search

`search` wraps the host datafeed's `searchSymbols` and returns its standard result
array unchanged. Callers should use the result `ticker` (falling back to
`symbol`) as the watchlist host symbol ID when adding a result to a list. The
host result also carries `exchange`, `inst`, and `logo_urls`; the Platform
Symbols API uses those fields for exact matching.

Search has no Atlas-side debounce, cache, or request queue; the add-symbol UI
debounces autocomplete input.

## Caching

`SymbolsApi` itself is a thin per-symbol proxy and keeps no second cache. It asks
the host datafeed for each call; the host may cache internally.

`SymbolCache` is the rendering-layer cache above it. It deduplicates in-flight
requests, normalizes case, caches both success and failure, and persists across
row remounts and list switches. Callers should use `SymbolCache.get` for render
data and `SymbolCache.resolve` only when a lookup is needed.

The host contract requires `resolveSymbol` to call one of its callbacks. If a host
never calls back, the resolve remains pending; there is no timer fallback.

## Non-goals

- Quote data; use the Quotes API and shared QuoteStore.
- A second symbol master or logo service; the host datafeed is the source.
- Platform-level symbol translation; that is the separate
  [Platform Symbols API](platform-symbols.md).
