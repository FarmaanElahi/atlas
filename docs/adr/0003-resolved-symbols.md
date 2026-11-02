# ADR 0003: Resolve watchlist symbols before rendering

- Status: Accepted
- Date: 2026-11-02

## Context

The host watchlist stores opaque host symbol IDs. The old architecture used those IDs directly for display and identity, which caused state-management issues and duplicated symbol knowledge across features. The standard TradingView watchlist resolves each stored symbol through the host datafeed before rendering it.

## Decision

Every watchlist row is resolved through the host datafeed's `resolveSymbol`. The row displays `symbolInfo.name`, uses `symbolInfo.ticker` as the quote key (falling back to `symbolInfo.name` when the host omits it), and takes the logo from the resolved symbol. A failed resolution keeps the raw host symbol as plain text with no logo and no quote; it is not treated as a different row.

List and combo dedup use the raw host symbol IDs from the source lists, before resolution. The host datafeed owns resolution caching; the Symbols API keeps no second cache.

## Consequences

- Rows can render before resolution completes; the display fills in when the resolved symbol arrives.
- Re-resolving a list asks the host again; the host’s cache makes that cheap.
- Quote subscriptions use the resolved `ticker` key.
- The symbol resolver stays a thin batch proxy; it does not become a second data store.
