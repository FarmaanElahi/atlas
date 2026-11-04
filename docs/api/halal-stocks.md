# Halal Stock API

Status: **internal v1**

Code:

- `src/core/lib/halal/halal.ts`
- `src/core/lib/halal/parser.ts`
- `src/core/lib/halal/protocol.ts`
- `src/core/lib/halal/types.ts`
- `src/background/halal/index.ts`
- `src/content/halal/halal-bridge.ts`

## Purpose

The Halal Stock API answers one question for a stock symbol:

- Is it **halal**?
- Is it **non-halal**?
- Or has it **not been verified** either way?

It also returns the verifying agency and whether the result is a definitive
verification.

The API is exposed as `window.atlasHalalStocks`. It is a MAIN-world API and
does not render UI. The watchlist can consume it later without knowing how the
external source is fetched or parsed.

## Source

The primary source is the public data feed used by Zamzam Capital's screener at
`https://screener.zamzam-capital.com/`. The page is a client-rendered app; the
actual stock rows come from its JSON feed:

```text
https://excell-final-worker.saif-ace.workers.dev/api/rows
```

Each row has `ticker`, `companyName`, and a boolean `status`:

| Feed status  | API status   | Verified | Meaning                              |
| ------------ | ------------ | -------- | ------------------------------------ |
| `true`       | `halal`      | `true`   | Listed as Shariah-compliant          |
| `false`      | `non-halal`  | `true`   | Listed as non-compliant              |
| missing/null | `unverified` | `false`  | No definitive status; never inferred |

The feed currently contains the full screener universe (roughly 1,777 NSE
symbols). The background service stores the rows in `chrome.storage.local` and
refreshes them at most once every 24 hours. A cached result is served
immediately; when it is stale, the refresh runs in the background.

If the feed is unavailable, the service falls back to the published halal stock
list at `https://zamzam-capital.com/halal-stock-list/`:

- A symbol present in the halal list becomes `halal` with the agency
  `Zamzam Capital`.
- A symbol absent from the halal list is `unverified`, not `non-halal`.
  Absence from a halal-only list is not evidence of non-halal status.

The fallback does not invent non-halal results. It only provides the negative
space that the published list can actually prove.

## API

```ts
type HalalStockStatus = "halal" | "non-halal" | "unverified";

interface HalalStockResult {
  symbol: string; // normalized NSE symbol
  name: string | null;
  status: HalalStockStatus;
  verified: boolean;
  agency: string | null;
  source: string;
  reason: string | null;
  checkedAt: number;
}

class HalalStockApi {
  check(symbols: readonly string[]): Promise<HalalStockResult[]>;
  get(symbol: string): Promise<HalalStockResult>;
  getCached(symbol: string): HalalStockResult | null;
  getState(): HalalStockState;
  subscribe(listener: (results: HalalStockResult[]) => void): () => void;
  dispose(): void;
}
```

### Symbol normalization

- Input may be a host symbol such as `NSE:TCS`; the exchange prefix is removed.
- The lookup symbol is trimmed and uppercased.
- Invalid symbols are ignored by `check`.
- Duplicate normalized symbols are looked up once.
- The API currently targets NSE symbols. It does not translate BSE codes or
  company names.

### `check`

Performs a lookup for all unique symbols and returns results in the
deduplicated input order. Results are cached and emitted to subscribers. The
background reads cached rows from extension storage; if the rows are missing it
fetches them, and if they are older than 24 hours it serves the cached rows and
refreshes them in the background.

### `get`

Convenience wrapper for one symbol. It rejects when the input cannot be
normalized or the source returns no result.

### `getCached` and `getState`

Return the last result without making a request.

### `subscribe`

The API publishes results after each successful `check`. Each subscriber gets a
copy of the result list. The returned function unsubscribes. There is no timer,
polling loop, or background refresh in the API layer; callers decide when to
refresh.

## Background flow

```text
window.atlasHalalStocks
  → PageBridgeClient (atlas:halal:request)
  → content script
  → requestBackground("halal/check")
  → service worker:
      read chrome.storage.local rows
      if missing: GET screener JSON rows (/api/rows) + map booleans
      if stale: serve cached rows, refresh in the background
      fallback: GET Zamzam halal stock list + parse table
  → normalized HalalStockResult[]
```

The service worker persists the raw screener rows in `chrome.storage.local`
under `atlas.halal.v1.rows`, together with a version and fetch timestamp. The
API keeps a separate in-memory result cache for the current chart page.

Cached rows are served even when stale. A stale cache triggers an asynchronous
refresh instead of making the user wait for the network.

## Host permissions

The manifest grants:

```text
https://zamzam-capital.com/*
https://excell-final-worker.saif-ace.workers.dev/*
```

The background service fetches without credentials; these are public pages and
endpoints.

## Errors and limitations

- With no cached rows, a failed screener request triggers the HTML-list fallback.
  With cached rows, a failed background refresh leaves the existing rows in place.
- A failed fallback rejects the check.
- Missing records are `unverified`; they are never converted to `non-halal`.
- The screener JSON feed is the public data source used by Zamzam's own
  frontend. Its URL or row shape can change without notice. The HTML-list
  fallback is deliberately independent of that feed.
- The published halal list can lag the screener database.
- Status is informational and is not investment advice.
- Watchlist, Earnings, and Screener rows render a small status dot from this
  API. The dot is green for halal, red for non-halal, and gray for unverified,
  and is only shown while the row is hovered or selected.
