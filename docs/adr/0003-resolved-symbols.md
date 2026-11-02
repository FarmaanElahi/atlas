# ADR 0003: Resolve watchlist symbols before rendering

- Status: Accepted
- Date: 2026-11-02

## Context

The host watchlist stores opaque host symbol IDs. The old architecture used those IDs directly for display and identity, which caused state-management issues and duplicated symbol knowledge across features. The standard TradingView watchlist resolves each stored symbol through the host datafeed before rendering it.

## Decision

Every watchlist row resolves its own raw host symbol through the host datafeed's `resolveSymbol`. The Symbols API forwards the standard TradingView `SymbolInfo` unchanged. The row displays `symbolInfo.name`, uses `symbolInfo.ticker` as the quote key (falling back to `symbolInfo.name` when omitted), and takes the logo from `symbolInfo.logo_urls`. A failed resolution rejects; the row catches it and keeps the raw host symbol as plain text with no logo and no quote.

There is no list-level batch or dedupe; the host owns batching and caching, and the Symbols API keeps no second cache.

## Consequences

- Rows can render before resolution completes; the display fills in when the resolved symbol arrives.
- Re-resolving a list asks the host again; the host’s cache makes that cheap.
- Quote subscriptions use the resolved `ticker` key.
- The symbol resolver stays a thin per-symbol proxy; it does not become a second data store.
