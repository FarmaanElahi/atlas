# Journal API

Status: **internal v1**

Code:

- `src/core/lib/journal/types.ts` — domain types and the `MatchingEngine` contract
- `src/core/lib/journal/journal.ts` — MAIN-world client at `window.atlasJournal`
- `src/core/lib/journal/protocol.ts` — page-bridge channel, operations, database constants
- `src/core/lib/journal/adapters/index.ts` — `TradebookAdapter` registry
- `src/core/lib/journal/adapters/zerodha.ts` — Zerodha Console tradebook parser
- `src/core/lib/journal/matching/index.ts` — engine registry, bucketing, `deriveTrades`
- `src/core/lib/journal/matching/bucket.ts` — shared lot matching
- `src/core/lib/journal/matching/fifo.ts` — FIFO and LIFO engines
- `src/core/lib/journal/matching/wavg.ts` — weighted-average engine
- `src/core/lib/journal/summary.ts` — filter-aware totals
- `src/core/lib/journal/store.ts` — `JournalStore` and the `JournalPersistence` contract
- `src/content/journal/journal-bridge.ts` — content-script relay to the service worker
- `src/background/journal/index.ts` — worker action handler
- `src/background/journal/idb.ts` — IndexedDB persistence under the extension origin
- `src/core/pages/journal/Journal.svelte` — page shell, header, tabs, metrics
- `src/core/pages/journal/JournalTrades.svelte` — sortable table with width tiers
- `src/core/pages/journal/JournalExecutions.svelte` — audit trail and clear account
- `src/core/pages/journal/ImportDialog.svelte` — account, file, preview, commit
- `src/core/pages/journal/columns.ts` — column sets per width tier and sort mapping
- `src/core/pages/journal/format.ts` — money, percent, duration, and IST formatting
- `src/core/pages/journal/settings.ts` — page settings parsing and query mapping
- `src/core/pages/index.ts` — page registration
- `src/core/components/ui/ui.css` — journal page styles
- `public/manifest.json` — `unlimitedStorage` permission

Related: [Widget bar API](widget-bar.md), [Platform Symbols API](platform-symbols.md),
[Background bridge](background-bridge.md), [Storage API](storage.md),
[Atlas architecture](../architecture.md),
[Journal state](../architecture/journal-state.md).

## Purpose

The Journal API records what a broker executed and derives what the trader
actually did. It ingests a broker tradebook export, stores the executions as an
immutable ledger, and derives round-trip trades on demand.

Executions are internal. Trades are the user-facing unit: one entry, one exit,
one result.

It is a class instance at `window.atlasJournal`. The client runs in the MAIN
world; the ledger lives in extension-origin IndexedDB inside the service worker.
The page never receives execution rows unless it asks for the executions audit
view, and it never touches storage directly.

It does not place orders, read live positions, authenticate with a broker, or
hold credentials. Atlas has no broker login.

## Vocabulary

| Term            | Meaning                                                                          |
| --------------- | -------------------------------------------------------------------------------- |
| Journal         | The book a trader looks at. Owns accounts, matching policy, and settings.        |
| Broker account  | One book inside a journal. `{ broker, accountId }`. Accounts never cross-match.  |
| Execution       | One broker fill. Immutable, the only stored trade fact.                          |
| Trade           | A derived round-trip: entry to flat, or the closed part of a partially open one. |
| Trade leg       | One order inside a trade, aggregating its fills.                                 |
| Matching policy | The rule that pairs entries with exits. Configurable per journal.                |

## Data model

A platform symbol is two fields, never a colon-delimited string, matching the
[Platform Symbols API](platform-symbols.md):

```ts
interface PlatformSymbol {
  exchange: string; // "NSE"
  tradingSymbol: string; // "RELIANCE"
}
```

Timestamps are epoch milliseconds. IST is a display and parsing concern, never a
stored one.

```ts
type BrokerId = "zerodha";
type OrderSide = "buy" | "sell";
type TradeDirection = "long" | "short";
type TradeStatus = "open" | "win" | "loss" | "breakeven";
type ProductBucket = "delivery" | "intraday" | "unknown";
type MatchingPolicy = "fifo" | "lifo" | "wavg";

interface Journal {
  id: string;
  name: string;
  createdAt: number;
  policy: MatchingPolicy;
}

interface BrokerAccount {
  id: string; // `${broker}:${accountId}`
  broker: BrokerId;
  accountId: string; // user-supplied, stable, half of the dedup key
  createdAt: number;
}

/** What an adapter produces. Account and import stamping happen in the worker. */
interface ParsedExecution {
  broker: BrokerId;
  brokerTradeId: string; // trade_id, or the synthesised fallback
  orderId: string;
  symbol: PlatformSymbol;
  side: OrderSide;
  quantity: number; // always positive
  price: number;
  fee: number; // 0 until a fee source exists
  product: ProductBucket;
  executedAt: number;
}

interface Execution extends ParsedExecution {
  id: string; // `${accountId}|${brokerTradeId}`
  accountId: string; // the account record id, not the raw broker identifier
  importId: string;
}

interface TradeLeg {
  orderId: string;
  side: OrderSide;
  quantity: number;
  avgPrice: number;
  value: number;
  fee: number;
  executedAt: number;
  fillCount: number;
  executionIds: string[];
}

interface Trade {
  tradeKey: string; // `${accountId}|${exchange}:${tradingSymbol}|${direction}|${openedAt}`
  accountId: string;
  symbol: PlatformSymbol;
  direction: TradeDirection;
  status: TradeStatus;
  quantity: number; // gross entered
  openQuantity: number; // 0 when closed
  avgEntryPrice: number;
  avgExitPrice: number | null;
  grossPnl: number;
  fees: number;
  netPnl: number;
  returnPct: number;
  openedAt: number;
  closedAt: number | null;
  durationMs: number | null;
  executionCount: number;
  legs: TradeLeg[];
}
```

Every field on `Trade` is derived. `brokerTradeId` and `accountId` are the only
identities that come from outside Atlas.

## Contract

```ts
interface JournalApi {
  readonly version: 1;
  readonly ready: Promise<void>;

  state(): Promise<JournalState>; // { journal, accounts }
  getJournal(): Promise<Journal>;
  listAccounts(): Promise<BrokerAccount[]>;
  addAccount(input: { broker: BrokerId; accountId: string }): Promise<BrokerAccount>;
  clearAccount(accountId: string): Promise<void>;

  parse(input: { adapterId: BrokerId; content: string }): ParseResult;
  countExisting(accountId: string, brokerTradeIds: string[]): Promise<number>;
  commitImport(input: CommitImportInput): Promise<ImportResult>;
  listImports(accountId?: string): Promise<ImportRecord[]>;

  listTrades(query?: TradeQuery): Promise<TradePage>;
  listExecutions(query?: ExecutionQuery): Promise<Execution[]>;

  setMatchingPolicy(policy: MatchingPolicy): Promise<Journal>;
  setAnnotation(tradeKey: string, notes: string): Promise<void>;
  listAnnotations(): Promise<Record<string, string>>;

  dispose(): void;
}

interface ParseResult {
  executions: ParsedExecution[];
  errors: ParseError[];
  totalRows: number;
}

interface ParseError {
  row: number; // 1-based data row, header excluded
  reason: string;
}

interface CommitImportInput {
  accountId: string; // the user-supplied identifier, not the account record id
  adapterId: BrokerId;
  fileName: string;
  raw: string;
  executions: ParsedExecution[];
  errors: ParseError[];
  totalRows: number;
}

interface ImportResult {
  importId: string;
  inserted: number;
  duplicates: number;
  errors: ParseError[];
}

interface ImportRecord {
  id: string;
  accountId: string;
  adapterId: BrokerId;
  fileName: string;
  importedAt: number;
  totalRows: number;
  inserted: number;
  duplicates: number;
  errors: ParseError[];
  hasRaw: boolean;
}

interface TradeQuery {
  accountIds?: string[]; // omitted means every account in the journal
  limit?: number;
  offset?: number;
  sort?: { field: keyof Trade; descending: boolean };
}

interface TradePage {
  trades: Trade[];
  totals: TradeTotals;
  total: number;
}

interface TradeTotals {
  netPnl: number;
  count: number;
  winRate: number;
  avgWin: number;
  avgLoss: number;
}
```

- `ready` settles after the first round trip completes, whether it succeeded or
  not. It never rejects, so callers can await it unconditionally; a real failure
  surfaces on the next call.
- `state` returns the active journal and its accounts in one round trip. It
  creates the `Default` journal on first use, so the extension is never in an
  empty-broken state.
- `parse` is pure and runs in the page. It takes the file text, not a file handle,
  and never writes.
- `countExisting` is the only pre-write read. It exists so the import preview can
  report duplicates without shipping every execution id back to the page.
- `commitImport` is additive-only. It creates the account if it is missing, stamps
  every execution with the account and import id, and a re-import of the same
  `brokerTradeId` for the same account increments `duplicates`.
- `clearAccount` is the only destructive call. It removes the account, its
  executions, its annotations, and its import records. It is not reachable from a
  single click.
- `listTrades` derives on every call. `totals` is computed over the same query
  filter as `trades`, not over the full page.
- `setMatchingPolicy` changes the journal's policy and invalidates the derivation
  memo. It does not rewrite stored data.
- `listExecutions` returns ledger rows for the audit tab only.
- `dispose` removes the page listener and is used by tests and page teardown;
  normal consumers do not call it.

## Usage

```ts
const journal = window.atlasJournal;
await journal.ready;

const account = await journal.addAccount({ broker: "zerodha", accountId: "AB1234" });
const parsed = journal.parse({ adapterId: "zerodha", content: csvText });
const duplicates = await journal.countExisting(
  account.id,
  parsed.executions.map((execution) => execution.brokerTradeId),
);

if (parsed.errors.length === 0 || confirmedWithErrors) {
  await journal.commitImport({
    accountId: account.accountId,
    adapterId: "zerodha",
    fileName: "tradebook.csv",
    raw: csvText,
    executions: parsed.executions,
    errors: parsed.errors,
    totalRows: parsed.totalRows,
  });
}

const { trades, totals } = await journal.listTrades({});
```

Two identifiers meet here and must not be confused. `addAccount` and
`commitImport` take the **user-supplied** identifier (`"AB1234"`); every other
call takes the **account record id** (`"zerodha:AB1234"`). The record id is what
`Execution.id` and `tradeKey` are built from, so it is the one used for queries.

## Ingestion

CSV is the only accepted format. The adapter contract is content-based, so a JSON
or live-API adapter is a new registry entry and no storage change.

```ts
interface TradebookAdapter {
  id: BrokerId;
  name: string;
  parse(content: string): ParseResult;
}
```

Parsing is per row. A malformed row produces one `ParseError` and does not fail
the import; a 4,000-row file with six bad rows imports 3,994 executions and
reports six errors. A file with no recognisable header fails as a whole.

### Zerodha

The Zerodha Console tradebook is CSV. The adapter reads headers
case-insensitively after trimming and unquoting:

```text
symbol, trade_date, exchange, segment, series, trade_type, quantity, price,
trade_id, order_id, order_execution_time
```

- Timestamps are parsed as IST (`+05:30`) and stored as epoch milliseconds. Both
  `YYYY-MM-DD` and `DD-MM-YYYY` forms appear in exports. The time may sit in
  `order_execution_time` or be appended to `trade_date`.
- `trade_type` maps `buy`/`BUY` to `buy` and `sell`/`SELL` to `sell`; anything
  else is an error for that row.
- Series suffixes `-EQ`, `-BE`, `-SM`, `-ST`, and `-BZ` are stripped from
  `tradingSymbol`.
- **The Console tradebook has no product column.** `series` is an equity series
  (`EQ`, `BE`), not a product, so rows are `product: "unknown"`. That is a single
  matching bucket per symbol, which is what a broker's own FIFO report does. If a
  later export or adapter supplies a `product` column, `MIS` maps to `intraday`
  and `CNC`/`NRML` to `delivery`; `unknown` remains its own bucket so it can never
  silently mix with either.
- A missing `trade_id` synthesises
  `${symbol}-${executedAt}-${order_id}-${quantity}-${price}`, which is stable for
  the same export and distinct across genuine separate fills.

## Matching

Matching runs **per account**. Two accounts in one journal never pair an entry
with another account's exit. The journal's unified list is a display concern, not
a netting rule.

```ts
interface MatchingEngine {
  readonly id: MatchingPolicy;
  readonly name: string;
  /** One bucket: one account, one symbol, one product, chronological. */
  match(executions: Execution[]): Trade[];
}
```

Buckets are keyed by `(accountId, exchange, tradingSymbol, product)`. Invariants
that hold for every policy:

- Intraday and delivery never share a bucket, even on the same symbol.
- Quantity is always positive; direction comes from the side of the opening fill.
- A position that flips sign closes one trade and opens another at the same
  execution.
- A partial exit leaves the trade `open` with `openQuantity > 0` and a
  `netPnl` for the closed portion only.
- `status` is `win` when `netPnl > 0`, `loss` when `netPnl < 0`, `breakeven` at
  zero, and `open` while `openQuantity > 0`.

Policy semantics:

| Policy | Pairs                                                                    |
| ------ | ------------------------------------------------------------------------ |
| `fifo` | Oldest open quantity first.                                              |
| `lifo` | Newest open quantity first.                                              |
| `wavg` | Weighted average cost across the open quantity, realised proportionally. |

`wavg` never produces a partial-lot identity; the realised figure is the same
whether lots are tracked or averaged.

## Storage and transport

The ledger is IndexedDB in the service worker, under the extension origin. The
broker page's origin holds no trade data. Rationale and alternatives are in
[Journal state](../architecture/journal-state.md).

```text
window.atlasJournal
  → atlas:journal:request
  → content script
  → chrome.runtime.sendMessage({ action: "journal/request" })
  → service worker
  → IndexedDB (extension origin)
  → atlas:journal:response
  → caller promise
```

The service worker router, request/response envelope, and timeouts are the shared
[Background bridge](background-bridge.md). Journal only adds its channel names
and its store contract.

The worker may be terminated between calls. Every call must therefore be
self-sufficient: no call depends on state left by a previous call. The derivation
memo is an in-memory optimisation that is discarded when the worker stops.

## State ownership

- **Persisted**: journals, accounts, executions, annotations, import records, and
  the retained raw CSV text.
- **Derived**: every `Trade`, every `TradeLeg`, and every total. Nothing derived
  is written to disk.
- **Runtime**: the active journal id, the derivation memo, and the current import
  preview. Losing any of these changes no stored fact.

Widget settings (column visibility, widths, sort, period, account filter) belong
to the page and are stored under `atlas.journal.v1.settings` in
`chrome.storage.local` through the [Storage API](storage.md). They are not part
of the ledger.

## Widget behavior

The surface is one page in the host widget bar, titled **Journal**, with two
tabs: **Trades** and **Executions**.

The header carries the journal name, the account count, a matching-policy
selector, an account filter when the journal holds more than one account, and an
Import button.

The Trades tab shows four filter-aware metrics — net P&L, win rate, trade count,
and average win against average loss — over a sortable table. Every column sorts
through the worker, so the whole journal is ordered, not just the visible page.

Column tiers exist because the host bar is often about 330px wide:

| Tier      | Width   | Columns                                                            |
| --------- | ------- | ------------------------------------------------------------------ |
| `full`    | ≥ 520px | Symbol, Account, Side, Qty, Entry, Exit, Net P&L, Return, Duration |
| `compact` | ≥ 300px | Symbol, Side, Qty, Net P&L, Return                                 |
| `tiny`    | < 300px | Symbol, Qty, Net P&L                                               |

The Account column appears only at `full` width and only when the journal holds
more than one account. An open trade shows `open` instead of a duration.

The Executions tab is the audit trail: fills grouped by account with a Clear
action behind a confirmation, and the import history showing each file, its
time, and its new/duplicate counts.

The empty state is an invitation to import, not an error.

### Import flow

Account, then file, then preview, then commit:

1. Type an account id or pick an existing one. A new account is created on
   commit.
2. Choose a CSV. The file is parsed in the page and duplicate ids are counted
   before anything is written.
3. The preview shows parsed executions, already-imported duplicates, and the
   first five row errors.
4. Commit writes the ledger and the audit record, then the page re-derives.

Nothing is written until the commit step, and a commit with zero parsed
executions is not offered.

### Page settings

Sort column, sort direction, account filter, and the active tab are stored under
`atlas.journal.v1.settings` in `chrome.storage.local` through the
[Storage API](storage.md). They are page preferences, not ledger facts.

Column visibility and column resizing are not implemented; the width tiers above
replace them.

## Errors

| Condition                    | Behavior                                                              |
| ---------------------------- | --------------------------------------------------------------------- |
| No bridge or worker          | The call rejects after the bridge timeout; the widget shows a retry.  |
| Unrecognised CSV header      | `parse` returns no executions and one error; no write occurs.         |
| Individual malformed row     | Row is skipped, an error carries its row number, import continues.    |
| Duplicate executions         | Import succeeds; `duplicates` counts skipped rows.                    |
| Same `accountId` typed twice | A second account is created and shown separately. It never merges.    |
| Worker restarted mid-preview | The preview is client-side, so it survives; the commit is idempotent. |

## Non-goals

- Broker authentication, API keys, or live position sync.
- Orders, positions, holdings, margins, and tax P&L. Only fills and derived
  round-trips.
- Non-CSV ingestion. The adapter seam is the extension point.
- Multi-journal user interface. The model supports it; the UI does not expose it.
- Cross-account netting.
- Editing or deleting an individual execution. The ledger is append-only; the
  only removal is `clearAccount`.
- Currency conversion. Amounts are INR.
- R-multiples and expectancy. Both need a risk input this model does not have.
- Chart markers. See below.

## Parked work

### Entry and exit markers

Plotting each trade's entry and exit on the chart is parked. The schema and the
symbol representation are already shaped for it: `Trade` carries
`symbol: { exchange, tradingSymbol }`, which
[Platform Symbols](platform-symbols.md) converts to a host symbol with no
re-parsing.

The missing capability is chart graphics. Atlas currently renders study-driven
text labels only; it has no shape or marker surface
(`createShape`, `createMultipositionShape`, or markings). That capability needs
its own contract document, including how markers survive a chart reload and what
happens when a series is replaced.

### Notes and trade annotations

`Annotation { tradeKey, notes }` exists in the store and the API, and the
`tradeKey` is rebuild-stable so notes survive re-derivation. No page surface
edits them yet: the notes cell, tags, stop-loss, and target are deferred. The
ledger and the key shape do not change when they arrive.

### Viewport overlay

A journal that covers the whole broker page, rather than the widget-bar pane, is
a separate capability. It needs its own injection target, stacking and focus
rules, and its own contract document. The widget-bar page needs none of it.

### Deferred ingestion adapters

JSON, XLSX, and live broker APIs. All three are `TradebookAdapter`
implementations. None touch the schema, storage, or matching layer.

## Delivery

- PR1: types, adapter registry, Zerodha adapter, matching engines, worker store,
  bridge, `JournalApi`, tests, and these documents.
- PR2: the Journal page — trades table, metrics, account filter, import flow,
  executions audit, and page settings.
- Later: entry and exit markers behind their own contract; the viewport overlay;
  notes, tags, and targets.
