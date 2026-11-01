# ADR 0003: Resolve watchlist symbols before rendering and dedup

- Status: Accepted
- Date: 2026-11-02

## Context

The host watchlist stores opaque host symbol IDs. The old architecture used those IDs directly for display and identity, which caused state-management issues and duplicated symbol knowledge across features. The standard TradingView watchlist resolves each stored symbol through the host datafeed before rendering it.

## Decision

Every watchlist row is resolved through the host datafeed's `resolveSymbol`. The row displays `symbolInfo.name`, uses `symbolInfo.ticker` as the canonical key for dedup and quote subscription (falling back to `symbolInfo.name` when the host omits it), and takes the logo from the resolved symbol. A failed resolution keeps the raw host symbol as plain text with no logo and no quote; it is not treated as a different row.

## Consequences

- Rows can render before resolution completes; the display fills in when the resolved symbol arrives.
- Resolutions are cached; failed resolutions are cached separately so a broken symbol does not re-resolve on every render.
- Combo dedup and quote subscriptions share the same `ticker` key.
- The symbol resolver becomes a reusable layer; quotes and search can consume it later.
