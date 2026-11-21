# Earnings API

Status: **internal v1** (API in PR1, page in PR2)

Code:

- `src/core/lib/earnings/earnings.ts` — MAIN-world client at `window.atlasEarnings`
- `src/core/lib/earnings/calendar.ts` — types, IST date helpers, NSE normalization
- `src/core/lib/earnings/protocol.ts` — page bridge and cache constants
- `src/background/earnings/index.ts` — NSE fetch, cache, and alarm
- `src/content/earnings/earnings-bridge.ts` — content-script bridge
- `src/content/background/runtime-client.ts` — content → service-worker transport
- `src/core/pages/earnings/Earnings.svelte` — page state, sections, filter, chart sync
- `src/core/pages/earnings/EarningsTable.svelte` — table and keyboard navigation
- `src/core/pages/earnings/EarningsRow.svelte` — lazy symbol resolution, quote, status
- `src/core/pages/earnings/EarningsSection.svelte` — date section header
- `src/core/pages/earnings/EarningsHeader.svelte` — refresh and overflow menu

Related: [Platform Symbols API](platform-symbols.md),
[Background bridge](background-bridge.md), [Atlas architecture](../architecture.md),
[Storage API](storage.md).

## Purpose

The Earnings API lists NSE board-meeting results for the recent past and the
next 45 days. It shows filed data, never estimates. A row is either `scheduled`
(the board meeting is filed but results are not) or `announced` (results are
filed, with the actual filing time).

It is a class instance at `window.atlasEarnings`. It is installed at
`document_start`, independently of the chart, because it only needs the page
bridge. The page never fetches NSE.

## Data model

A platform symbol is two fields, never a colon-delimited string:

```ts
interface PlatformSymbol {
  exchange: string; // "NSE"
  tradingSymbol: string; // "RELIANCE"
}
```

An event carries the same two fields plus the filing data:

```ts
interface EarningsEvent {
  exchange: string;
  tradingSymbol: string;
  company: string;
  dateKey: string; // IST day, "2026-11-03"
  status: "scheduled" | "announced";
  announcedAt: string | null; // ISO instant
  note: string;
}
```

`dateKey` is the IST calendar day. `announcedAt` is a real filing instant, not
the board-meeting date. The API does not expose a combined symbol string, a
`date` field, or an `announcedTimestamp`; consumers derive display values from
these fields.

## Contract

```ts
interface EarningsState {
  status: "starting" | "ready" | "unavailable";
  market: "NSE";
  events: EarningsEvent[];
  fetchedAt: number | null;
  stale: boolean;
  loading: boolean;
  error: string | null;
}

interface EarningsApi {
  readonly version: 1;
  readonly market: "NSE";
  readonly status: "starting" | "ready" | "unavailable";
  readonly ready: Promise<"ready" | "unavailable">;

  getState(): EarningsState;
  getEvents(): EarningsEvent[];
  getEventsForDay(dateKey: string): EarningsEvent[];
  getBySymbol(symbol: PlatformSymbol): EarningsEvent[];
  getNextEvent(symbol: PlatformSymbol, fromDateKey?: string): EarningsEvent | null;

  subscribe(listener: (state: EarningsState) => void): () => void;
  refresh(options?: { force?: boolean }): Promise<EarningsState>;
}
```

- `getBySymbol` matches exact `exchange` and `tradingSymbol`, case-insensitively
  after trimming and uppercasing. There is no host-ID lookup and no company-name
  fallback.
- `getNextEvent` defaults `fromDateKey` to today in IST.
- `subscribe` adds the listener and emits the current snapshot in a microtask.
  Each listener receives a fresh top-level object and event array.
- `ready` resolves once, on the first terminal state: `ready` when a calendar is
  available, `unavailable` when the first load fails with no cached events.
  Later refreshes can move `status` back to `ready`; `ready` itself never
  rejects.
- `refresh({ force: true })` waits for the network path. A normal refresh prefers
  a fresh cache and may return a stale cache while a background refresh runs.
- `dispose()` exists for tests and page teardown; normal consumers do not call
  it.

## Cache and refresh

The service worker owns the cache and the network:

- Cache key: `atlas.earnings.v1.cache` in `chrome.storage.local`.
- Cache record: `{ version, fetchedAt, fetchedDay, events }`.
- TTL: 30 minutes, plus an IST-day rollover check.
- Alarm: `atlas:earnings-refresh`, every 30 minutes, with a one-minute delay.
- A fresh cache returns immediately.
- A stale cache returns immediately with `stale: true`; one background refresh
  starts and pushes the new calendar to open pages through
  `chrome.storage.onChanged`.
- No cache waits for the network. The page bridge timeout is 60 seconds; the
  worker uses 20-second NSE requests and a 10-second warm-up retry.
- A forced refresh waits for the network. On failure, a cached calendar is
  returned as stale rather than blanking the page.

The page never polls. Alarm refreshes reach open pages through the content
script's storage-change relay.

## Data source

Two NSE endpoints, fetched by the service worker:

- `GET https://www.nseindia.in/api/event-calendar` — filed board meetings from
  yesterday through the next 45 days, filtered to notices whose purpose
  includes `Financial Results`.
- `GET https://www.nseindia.in/api/corporate-announcements` — corporate
  filings from the last three days through today, filtered to results
  announcements.

NSE 301s `nseindia.com` to `nseindia.in`, so the worker calls the `.in` host
directly. Both domains stay in `host_permissions`: an extension fetch that
redirects to a host outside its permissions loses the CORS exemption, and NSE
sends two `Access-Control-Allow-Origin` headers, which Chrome rejects.

Rows marked cancelled, postponed, or rescheduled are dropped. A calendar row
becomes `announced` when a results filing for the same ticker lands within three
days of the meeting date. A bare `Outcome of Board Meeting` counts only when the
company has an active results meeting that day or the next. A results filing
with no calendar row is kept as a surprise result on its announcement day.

Newspaper notices, investor presentations, press releases, and call updates are
ignored. They restate results; they are not the filing. If a company files
several outcomes, the first one is used.

## Page behavior

The page is titled **Earnings** and uses the Watchlist table/list patterns rather
than the v1 earnings CSS.

- The filter matches the trading symbol or company name. A matching forward
  section is temporarily expanded, even if it was collapsed.
- Sections are grouped by IST date. Today, Yesterday, and Tomorrow are expanded
  by default; forward dates are collapsed. Collapse state is session-only.
- The header overflow menu expands or collapses every visible section and shows
  the source (`NSE filings`) and last update time.
- Columns are Symbol, Chg%, and Status. The symbol cell shows the logo or
  monogram and the trading symbol; the company name and filing note are in the
  row tooltip. Announced rows show a check mark and the filing time in IST;
  pending rows show `Scheduled`.
- A small dot appears after the trading symbol. It is subtle green for halal,
  subtle red for non-halal, and gray for unverified or missing results, but only
  while the row is hovered or selected.
- Quotes and host-symbol resolution start only for rows near the viewport. This
  keeps a 1,000-row calendar from issuing one host search per row at once.
  Collapsed sections and filtered-out rows hold no subscriptions.
- Clicking a row translates the platform symbol to a host symbol and switches
  the linked chart. The selected row follows the chart through
  `atlasPlatformSymbols.toPlatform`. A failed lookup shows a short toast and
  leaves the chart where it was.
- Arrow keys, Home, and End move through the rendered rows and follow the chart
  selection. The navigation helper is shared with the Watchlist.
- The page hides Chg% at very narrow widget-bar widths and uses the compact
  status column before that.
- A cold-load failure shows an error and `Try again`. A refresh failure with
  existing events keeps the rows visible; there is no stale badge.

## Transport

Earnings uses the shared [Background bridge](background-bridge.md):

- Page requests use the `atlas:earnings:*` channel.
- The content script forwards them to the service worker as the
  `earnings/request` action.
- The worker owns the cache, NSE requests, and the alarm.
- Alarm cache writes reach open pages through the content-script storage relay
  and the `atlas:earnings:changed` event.

The bridge contract, error envelope, timeouts, and the steps for adding another
consumer are documented separately. They are not Earnings-specific.

## Failure behavior

- A cold-start network failure produces `status: "unavailable"`, an `error`
  string, and no events.
- A later failure with existing events keeps the rows, sets `stale: true`, and
  stores the error. The page is not blanked.
- A missing host symbol does not drop an earnings row. The row remains, with no
  quote or chart action.
- A malformed calendar response is rejected as a whole; it is not partially
  displayed.

## Non-goals

- BSE earnings data. BSE is a valid platform-symbol shape, but PR1 has no BSE
  source.
- Estimates, predicted dates, or inferred times. NSE publishes the meeting
  date and, after filing, the actual time.
- Watchlist earnings markers.
- A general background event bus. The bridge carries typed requests and
  feature-owned change notifications.

## Delivery

- PR1: bridge, service worker, NSE fetch/cache, Earnings API, Platform Symbols
  API, tests, and docs.
- PR2: the Earnings page, stacked on PR1.
