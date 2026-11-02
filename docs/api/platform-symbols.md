# Platform Symbols API

Status: **internal v1**

Code: `src/core/lib/platform-symbols/platform-symbols.ts`.

Related: [Earnings API](earnings.md), [Symbols API](symbols.md),
[Atlas architecture](../architecture.md).

## Purpose

The Platform Symbols API translates a platform symbol into the opaque host
symbol ID used by the chart and quote feed, and back. It is a `PlatformSymbolsApi`
instance at `window.atlasPlatformSymbols`, installed after the chart is ready
because it depends on the host datafeed.

The platform symbol is two fields, never a colon-delimited string:

```ts
interface PlatformSymbol {
  exchange: string; // "NSE"
  tradingSymbol: string; // "RELIANCE"
}
```

## Contract

```ts
interface ResolvedPlatformSymbol extends PlatformSymbol {
  hostSymbol: string; // opaque host ID
  name: string;
  description: string;
  logoUrls: string[];
}

interface PlatformSymbolsApi {
  resolve(symbol: PlatformSymbol): Promise<ResolvedPlatformSymbol | null>;
  toPlatform(hostSymbol: string): Promise<PlatformSymbol | null>;
}
```

- Inputs are trimmed and uppercased. An empty exchange or trading symbol
  resolves to `null`.
- `resolve` returns the exact host symbol, display name, description, and logo
  URLs. It returns `null` when no exact host match exists.
- `toPlatform` resolves the host symbol through `atlasSymbols.resolve` and uses
  the host's `exchange` and `name` fields. It returns `null` when the host
  cannot supply both.
- Both methods cache positive and negative results for the page session. A
  transport failure is not cached.

## Host lookup

`resolve` calls `atlasSymbols.search(tradingSymbol, exchange, "EQ")` and filters
the host result. The Dhan search endpoint ignores its exchange argument, so the
API filters client-side:

1. `row.exchange === exchange`
2. `row.inst === "EQ"`
3. Prefer the exact equity series `symbol === "<tradingSymbol>-EQ"`, then the
   known NSE equity series `BE`, `BZ`, `BL`, and `BT`.

The first exact match wins. There is no company-name fuzzy match and no
arbitrary prefix match. The result's `ticker` is the opaque host symbol; the
search result already carries the display name, description, and logo, so no
second resolve is required for the forward direction.

## Reverse lookup

`toPlatform(hostSymbol)` calls `atlasSymbols.resolve(hostSymbol)`. On Dhan that
returns `name` as the NSE trading symbol and `exchange` as `NSE`, for example:

```text
"NSEE2885:RELIANCE INDUSTRIES"
  → { name: "RELIANCE", exchange: "NSE" }
  → { exchange: "NSE", tradingSymbol: "RELIANCE" }
```

A host that does not expose those fields returns `null`. The API does not guess
from a description or a company name.

## Caching

The cache is in-memory and per page. There is no persisted instrument master and
no CSV download. An uncached symbol costs one host search; a repeated lookup
costs nothing. Concurrent lookups for the same symbol share one host request.

## Failure behavior

A failed search or resolve returns `null` and logs a warning. The caller keeps
the earnings row and omits the quote or chart action. It does not drop the row
or show a symbol error.

## Non-goals

- Downloading or parsing an instrument master.
- BSE earnings data.
- Fuzzy company-name matching.
- A public combined `EXCHANGE:TICKER` string format.
