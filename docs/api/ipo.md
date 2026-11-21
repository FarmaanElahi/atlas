# IPO API

Status: **internal v1**

Code:

- `src/core/lib/ipo/ipo.ts` — MAIN-world API and range setting
- `src/core/lib/ipo/parser.ts` — scanner request and response normalization
- `src/core/lib/ipo/protocol.ts` — bridge messages, ranges, storage key
- `src/background/ipo/index.ts` — TradingView scanner fetcher
- `src/core/pages/ipo/Ipo.svelte` — IPO page
- `src/core/pages/ipo/IpoRow.svelte` — listed-IPO row

Related: [Background bridge](background-bridge.md),
[Platform Symbols API](platform-symbols.md), [Atlas architecture](../architecture.md).

## Purpose

The IPO page lists Indian stocks that have already started trading and whose
first TradingView bar falls inside the selected lookback window. Upcoming IPOs
without a first bar are excluded.

The tab and page are titled **IPO**. The global API is `window.atlasIpo`.

## Contract

```ts
type IpoRange = 3 | 7 | 15 | 30 | 90 | 180 | 365;

interface IpoRow {
  key: string;
  exchange: string;
  tradingSymbol: string;
  company: string;
  firstBarTime: number;
  ipoDate: number;
  listedAt: string; // IST date key
  ageDays: number;
  last: number | null;
  change: number | null; // percent
  valueTraded: number | null;
  offerPrice: number | null;
  priceRange: string | null;
  offerPerformance: number | null;
  issueAmount: number | null;
  marketCap: number | null;
  offeredShares: number | null;
}

interface IpoState {
  status: "idle" | "loading" | "ready" | "error";
  range: IpoRange;
  hiddenColumns: string[];
  columnWidths: Record<string, number>;
  rows: IpoRow[];
  fetchedAt: number | null;
  error: string | null;
}
```

```ts
class IpoApi {
  readonly ready: Promise<void>;
  getState(): IpoState;
  getRange(): IpoRange;
  subscribe(listener: (state: IpoState) => void): () => void;
  setRange(range: IpoRange): Promise<void>;
  setColumnVisible(key: IpoColumnKey, visible: boolean): Promise<void>;
  setColumnWidths(widths: Record<string, number>): Promise<void>;
  refresh(): Promise<IpoState>;
  dispose(): void;
}
```

The range defaults to 7 days and is stored in
`chrome.storage.local` under `atlas.ipo.v1.range`. The page fetches immediately
after the saved range loads. Changing the range persists it and refreshes the
table.

Hidden columns and column widths are also UI preferences, stored under
`atlas.ipo.v1.hiddenColumns` and `atlas.ipo.v1.columnWidths`. IPO rows and
scanner responses are never stored.

## Source

The service worker posts to:

```text
https://scanner.tradingview.com/india/scan?label-product=popup-screener-stock-table
```

The request sorts Indian stocks by `ipo_offer_date` descending and requests
these relevant IPO columns:

- `first_bar_time` — fallback listing timestamp; a non-null value means the
  symbol is actually trading
- `ipo_offer_date` — direct IPO offer/listing date
- `ipo_offer_price`
- `ipo_price_range`
- `ipo_offer_price_performance`
- `ipo_deal_amount`
- `ipo_market_cap`
- `ipo_offered_shares`
- `has_ipo_data`
- `Perf.All` — performance since the symbol's first bar, used as since-listing performance for a newly listed stock
- `Perf.All_abs` — absolute change used to show the first-bar listing price

The scanner is asked for up to 2,000 rows so the one-year window is not
artificially truncated. Normalization then applies the selected
lookback window and drops rows that have no first bar or a future first bar.
It also falls back to `first_bar_time` when `ipo_offer_date` is absent.

The 3D, 7D, 15D, 1M, 3M, 6M, and 1Y ranges are calendar-day windows. This is a
listing-age window, not a trading-session window.

## Page behavior

- A segmented range control switches between 3D, 7D, 15D, 1M, 3M, 6M, and 1Y.
- The header overflow menu controls which data columns are visible.
- Clicking a column header sorts by that column; clicking it again reverses the
  direction. Null values sort after real values.
- Column dividers can be dragged to resize adjacent columns; widths are saved
  with the other UI preferences.
- Rows show symbol, listing age, last price, today's change percent, change
  since listing (first TradingView bar), change since the IPO offer price, and
  issue size in ₹ crore. The listing-price and offer-price tooltips explain the
  difference. The row tooltip includes company, exchange, and offer price.
- Each row has the same Watchlist color ribbon on the left.
- Right-clicking a row opens the shared Watchlist context menu with color,
  add-to/remove-from-list, focus, create-list, add-symbol, section, and delete
  actions.
- Clicking a row resolves the exchange/ticker through `atlasPlatformSymbols` and
  switches the linked chart symbol.
- Arrow keys, Home, and End move through the rendered rows and select the chart
  symbol, matching the Watchlist and Earnings tables.
- The footer shows the number of listed IPOs in the current result.
- The scanner response is volatile and is held in page memory only. No scan
  results are persisted.

## Host permissions

The manifest grants `https://scanner.tradingview.com/*` so the service worker
can fetch the public scanner response without putting the request in the page.

## Limitations

- TradingView scanner rows and field availability can change without notice.
- The 2,000-row cap covers the configured one-year listing window in practice,
  but is not an unbounded history query.
- The page does not include upcoming or pre-IPO instruments.
