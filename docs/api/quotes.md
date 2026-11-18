# Quotes API

Status: **internal v1**

Code: `src/core/lib/quotes/quotes.ts`,
`src/core/lib/quotes/quote-store.ts`, `types/chart.d.ts`.

Related: [Watchlist API](watchlist.md), [Symbols API](symbols.md),
[Atlas architecture](../architecture.md).

## Purpose

The Quotes API subscribes a consumer to the host datafeed's quote stream for one
resolved symbol ticker. It is the low-level datafeed adapter.

Watchlist rows do not call `QuotesApi.subscribe` directly. They acquire a ticker
from the shared `QuoteStore`, which owns one reference-counted datafeed
subscription per ticker and retains the last quote for remounts.

`QuotesApi` is a class instance at `window.atlasQuotes`, injected once the chart
widget is ready.

## Host assumptions

- The host datafeed exposes `subscribeQuotes(symbols, fastSymbols, listener, guid)`.
- The host datafeed exposes `unsubscribeQuotes(guid)`.
- Quote callbacks deliver an array of `QuoteData`; the API filters the requested
  ticker.
- The quote key is the resolved `SymbolInfo.ticker`, falling back to
  `SymbolInfo.name`.

## Contract

```ts
subscribe(ticker: string, listener: (quote: QuoteData) => void): () => void;
```

- `subscribe` starts one host subscription and returns its cleanup function.
- The cleanup function unsubscribes the same listener GUID and is idempotent.
- `QuotesApi` is a thin adapter. Callers that render multiple rows should use
  `QuoteStore` so one ticker has one host subscription.
- There is no polling loop or timer.

## Shared QuoteStore

Code: `src/core/lib/quotes/quote-store.ts`.

```ts
get(ticker: string): QuoteData | null;
acquire(ticker: string): () => void;
```

- `get` returns the last cached quote for a ticker immediately, including while a
  remount is re-acquiring the subscription.
- `acquire` increments the ticker reference count, creating the host
  subscription on the first reference.
- The returned release function is idempotent. Releasing the last reference stops
  the host subscription; the cached quote is retained.
- A datafeed error quote is stored like any other quote. The row shows quote
  cells only for `s === "ok"`; the symbol row remains present.
- `QuoteStore` is created per `window.atlasQuotes` instance, so a new chart API
  does not reuse cached data from a previous API object.
- A quote is stored only when its `v.ltt` is greater than the last stored
  `ltt` for that ticker. Older and equal timestamps are ignored.
- A quote without `v.ltt` is discarded. The host's `getQuotes` snapshot has no
  `ltt`, so it never replaces a live quote.

## Quote data

`QuoteData` is the host shape:

```ts
{
  s: "ok" | "error";
  n: string; // symbol ticker
  v?: {
    lp?: number; // last price
    ch?: number; // change
    chp?: number; // change percent
    // other standard quote fields pass through
  };
  errmsg?: string;
}
```

## Failure behavior

A host error quote is forwarded as `QuoteData` with `s: "error"`. A consumer
can show no quote data; the symbol row remains present.

## UI

Watchlist rows use the resolved ticker (falling back to the resolved name) to
look up `QuoteStore`. The row renders Last, Chg, Chg%, and Turnover from the
cached quote. Quote cells are not cleared merely because a row remounts. Initial
row rendering waits until every symbol in the list has been resolved; quotes may
arrive after the rows mount.

## Non-goals

- Pixel-level UI matching, header actions, or full interaction polish.
- A separate quote master; the host datafeed is the source.
- Symbol resolution; use the Symbols API and its shared cache before
  subscribing.
