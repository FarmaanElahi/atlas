# Glossary

## Watchlist

The Atlas-owned watchlist page in the host widget bar, and the global read API
behind it. It is additive: the host's own watchlist page remains available.

## Host watchlist

The charting library's own watchlist page and manager. It owns its lists, names,
order, ids, and persistence. Atlas reads it but never removes or hides its page.

## List

A host watchlist. A list has an ID, a title, and a flat array of host symbol IDs.

## Active list

The host list currently shown by the host. `getActiveListId()` returns it; `getList(id)` reads its symbols.

## Host symbol ID

The symbol string the host watchlist stores and accepts, for example
`NSEE1134:APOLLO MICRO SYSTEMS`. It is not the display ticker and not the
resolved identity.

## Native list format

The host watchlist's flat symbol array. Entries are host symbol IDs; entries
prefixed with `###` are section dividers.

## Resolved symbol

The standard TradingView `SymbolInfo` returned by the host datafeed's
`resolveSymbol` for a stored symbol. The display name is `name`; the quote key is
`ticker`; the logo comes from `logo_urls`. A failed resolution rejects; the row
falls back to the raw host symbol.

## Symbols API

The class instance exposed at `window.atlasSymbols`. It resolves host symbol IDs
through the host datafeed's `resolveSymbol`. It is shared by the Watchlist,
Quotes (PR2), and Search (PR4).
