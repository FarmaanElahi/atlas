# Quotes API

Status: **internal v1 (PR2)**

Code: `src/core/lib/quotes/quotes.ts`, `types/chart.d.ts`.

Related: [Watchlist API](watchlist.md), [Symbols API](symbols.md),
[Atlas architecture](../architecture.md).

## Purpose

The Quotes API subscribes a consumer to the host datafeed's quote stream for one
resolved symbol ticker. Subscriptions belong to the consumer; there is no global
quote store or global subscription coordinator.

It is a `QuotesApi` class instance at `window.atlasQuotes`, injected once the
chart widget is ready.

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
- Each row/component owns its subscription. Removing the component removes the
  subscription through the effect cleanup.
- There is no Atlas-level quote cache, polling loop, or timer.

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

## Non-goals for PR2

- Quote columns or any watchlist UI changes.
- A global quote store or subscription manager.
- Symbol resolution; use the Symbols API before subscribing.
