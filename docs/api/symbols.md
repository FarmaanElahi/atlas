# Symbols API

Status: **internal v1 (PR1)**

Code: `src/core/lib/symbols/symbols.ts`, `src/core/lib/find-api.ts`, `src/core/lib/unsupported-error.ts`, `types/symbols.d.ts`.

Related: [Watchlist API](watchlist.md), [Atlas architecture](../architecture.md), [Glossary](../../GLOSSARY.md).

## Purpose

The Symbols API resolves host symbol IDs to the information the UI needs to render them: display name, ticker key, description, and logo. It wraps the host datafeed's `resolveSymbol` so the Watchlist, Quotes, and Search use one resolution path.

It is a `Symbols` class instance at `window.atlasSymbols` — the same pattern as `window.atlasWidgetBar` and `window.atlasWatchlist`. There is no separate interface or facade. Same-origin frames discover it with `findSymbols()`, mirroring `findWidgetBar()`.

## Host assumptions

- The host chart exposes a datafeed with `resolveSymbol`.
- The stored symbol is a host symbol ID, not a display ticker.
- `symbolInfo.name` is the visible short name.
- `symbolInfo.ticker` is the canonical key for data and quote requests; it falls back to `symbolInfo.name` when omitted.
- `symbolInfo.logo_urls` supplies the logo when present. The first URL is used.

## Contract

| Method                 | Behavior                                                                                                                                        |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `resolve(symbol)`      | Resolve one host symbol ID. Returns a resolved symbol or a plain fallback; never rejects for a symbol-level failure.                            |
| `resolveMany(symbols)` | Resolve host symbol IDs in input order. Duplicate trimmed keys are sent to the host once; each result keeps the exact input string in `symbol`. |
| `search(query)`        | Unsupported until PR4.                                                                                                                          |

The resolved symbol is a data shape, not an API interface:

```ts
{
  symbol: string; // exact host symbol ID given to resolve, including surrounding whitespace
  name: string; // symbolInfo.name, or the raw symbol on failure
  ticker: string; // symbolInfo.ticker, falling back to name
  description: string; // symbolInfo.description, or ""
  logoUrl: string | null;
  resolved: boolean; // false when the host could not resolve
}
```

## Failure behavior

A symbol-level failure returns `{ resolved: false, name: symbol, ticker: symbol, description: "", logoUrl: null }`. The Watchlist renders the raw host symbol as plain text, with no logo and no quote. It does not drop the row or show an error state.

## Caching

The host datafeed owns resolution caching. The Symbols API keeps no second cache; it is a thin batch proxy. Re-resolving a list asks the host again.

The host contract requires `resolveSymbol` to call one of its callbacks. If a host never calls back, the batch remains pending; there is no timer fallback.

## Non-goals for PR1

- Symbol search (PR4).
- Quote data (PR2).
- A second symbol master or logo service; the host datafeed is the source.
- Cross-broker symbol normalization.
