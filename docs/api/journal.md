# Journal API

Status: **internal v2**

Code:

- `src/core/lib/journal/types.ts` — `Trade`, `TradeFill`, `TradeSummary`, `Journal`, `BrokerAccount`
- `src/core/lib/journal/brokers.ts` — broker ids and display names
- `src/core/lib/journal/capital.ts` — `CapitalEntry` and `CapitalEventType`
- `src/core/lib/journal/performance.ts` — NAV unitization, TWR, XIRR, drawdown, allocation
- `src/core/lib/journal/trade.ts` — derived quantities, P&L, return, R, and status
- `src/core/lib/journal/journal.ts` — MAIN-world client at `window.atlasJournal`
- `src/core/lib/journal/protocol.ts` — page-bridge channel, operations, database constants
- `src/core/lib/journal/ledger.ts` — `LedgerStore` and the `LedgerPersistence` contract (journals and trades)
- `src/core/lib/journal/storage-persistence.ts` — the trade ledger in `chrome.storage.local`, one key
- `src/core/lib/journal/storage-executions.ts` — the execution ledger in `chrome.storage.local`, one key
- `src/core/lib/journal/store.ts` — `ExecutionStore` for the CSV execution ledger
- `src/core/lib/journal/summary.ts` — list totals
- `src/core/lib/journal/adapters/` — the separate CSV ingestion path (see [Import](#import))
- `src/core/pages/journal/` — the Journal widget and its trade editor
- `public/manifest.json` — `unlimitedStorage` permission

Related: [Widget bar API](widget-bar.md), [Platform Symbols API](platform-symbols.md),
[Background bridge](background-bridge.md), [Storage API](storage.md),
[Atlas architecture](../architecture.md),
[Journal state](../architecture/journal-state.md),
[Journal calculations](../architecture/journal-calculations.md).

## Purpose

The Journal API records what a trader decided to do.

A **trade** is the primitive: one position, long or short, opened by entries and
closed by exits. A trader can write one down by hand. Broker fills are evidence
that may later attach to a trade; they are not what defines it.

This is a trading journal, not a broker mirror. The record uses journal
vocabulary — entry, exit, long, short, risk — not broker vocabulary.

## Vocabulary

| Term          | Meaning                                                                   |
| ------------- | ------------------------------------------------------------------------- |
| Trade         | One position, authored by the trader. The only stored unit.               |
| Fill          | One execution inside a trade: side, quantity, price, time, fee.           |
| Entry         | A fill that opens the position. Buys for a long, sells for a short.       |
| Exit          | A fill that closes the position. Sells for a long, buys for a short.      |
| Direction     | `long` or `short`. Chosen by the trader, never inferred from fills.       |
| Open quantity | Total entry quantity minus total exit quantity.                           |
| Journal       | The book that owns trades, accounts, and capital. Independent of brokers. |
| Account       | A broker book inside one journal. It owns executions, not trades.         |
| R multiple    | Net P&L over the risk taken, when a stop-loss is recorded.                |

## Data model

A symbol is two fields, never a colon-delimited string, matching the
[Platform Symbols API](platform-symbols.md):

```ts
interface PlatformSymbol {
  exchange: string; // "NSE"
  tradingSymbol: string; // "RELIANCE"
}
```

Timestamps are epoch milliseconds. IST is a display concern, never a stored one.

```ts
type Direction = "long" | "short";
type FillSide = "buy" | "sell";
type TradeStatus = "open" | "win" | "loss" | "breakeven";

interface TradeFill {
  id: string;
  side: FillSide;
  quantity: number; // always positive
  price: number;
  at: number;
  fee: number;
}

interface Trade {
  id: string;
  journalId: string; // the journal owns the trade; there is no account field
  symbol: PlatformSymbol;
  direction: Direction;
  fills: TradeFill[];
  notes: string;
  tags: string[];
  stopLoss: number | null;
  target: number | null;
  createdAt: number;
  updatedAt: number;
}
```

Everything below is computed from a trade and never stored:

```ts
interface TradeSummary {
  trade: Trade;
  entryQuantity: number;
  exitQuantity: number;
  openQuantity: number;
  avgEntryPrice: number; // quantity-weighted
  avgExitPrice: number | null; // null when there are no exits
  openedAt: number; // earliest fill
  closedAt: number | null; // latest fill, or null while open
  durationMs: number | null;
  grossPnl: number; // realised on the closed quantity
  fees: number; // realised fees; entry fees prorated to the closed quantity
  netPnl: number;
  returnPct: number;
  rMultiple: number | null;
  status: TradeStatus;
}
```

`Trade` is the only stored shape. `TradeSummary` is rebuilt on every read, so a
derived-value change — a correction to R, say — needs no migration.

An account is stored once and scoped to a journal:

```ts
type BrokerId = "zerodha" | "dhan" | "upstox" | "angelone" | "other";

interface BrokerAccount {
  /** Journal-scoped account id. */
  id: string;
  journalId: string;
  broker: BrokerId;
  /** Broker client id, entered by the trader. */
  accountId: string;
  /** Display name; defaults to the client id. */
  label: string;
  createdAt: number;
}
```

The same broker client id may be used in two journals. The journal is part of the
account id, so their fills never collide. Accounts are provenance only: trades,
NAV, TWR, XIRR, drawdown, and totals are always unified across every account in
the journal. Per-account P&L and per-account NAV are not part of this API.

## Contract

```ts
interface JournalApi {
  readonly version: 2;
  readonly ready: Promise<void>;

  state(): Promise<JournalState>; // { journal, accounts }
  createTrade(input: TradeInput): Promise<TradeSummary>;
  updateTrade(id: string, input: TradeInput): Promise<TradeSummary>;
  deleteTrade(id: string): Promise<void>;
  listTrades(query?: TradeQuery): Promise<TradePage>;
  getTrade(id: string): Promise<TradeSummary | null>;

  listCapital(): Promise<CapitalEntry[]>;
  addCapital(input: CapitalInput): Promise<CapitalEntry>;
  deleteCapital(id: string): Promise<void>;
  performance(input?: PerformanceQuery): Promise<CapitalSummary>;

  addAccount(input: {
    broker: BrokerId;
    accountId: string;
    label?: string;
  }): Promise<BrokerAccount>;
  listAccounts(): Promise<BrokerAccount[]>;
  deleteAccount(id: string): Promise<void>;

  dispose(): void;
}

interface TradeInput {
  symbol: PlatformSymbol;
  direction: Direction;
  fills: TradeFill[];
  notes: string;
  tags: string[];
  stopLoss: number | null;
  target: number | null;
}

interface TradeQuery {
  direction?: Direction;
  status?: TradeStatus;
  symbol?: string; // case-insensitive trading-symbol match
  tag?: string;
  from?: number; // openedAt >= from
  to?: number; // openedAt <= to
  limit?: number;
  offset?: number;
  sort?: { field: TradeSortField; descending: boolean };
}

type TradeSortField = "openedAt" | "symbol" | "direction" | "netPnl" | "returnPct" | "durationMs";

interface TradePage {
  trades: TradeSummary[];
  totals: TradeTotals;
  total: number;
}

interface TradeTotals {
  netPnl: number;
  count: number;
  winRate: number;
  avgWin: number;
  avgLoss: number;
  /** Realised on closed trades only; open trades count in `count`. */
  totalR: number;
}
```

- `createTrade` requires at least one fill. A trade with no fills has no entry
  price and no meaning.
- `updateTrade` replaces the whole record. Ids on incoming fills are preserved;
  fills without an id are treated as new.
- `deleteTrade` is a hard delete of one trade. It touches no other trade and no
  imported execution.
- `listTrades` derives every summary. `totals` follows the query filter, not the
  returned page.
- `state()` and `listAccounts()` return only the active journal's accounts.
- `addAccount` is explicit. It creates one account or returns the existing one
  with the same broker and client id in that journal. It never creates from an
  import.
- `deleteAccount` removes the account, its executions, and its import records. It
  is refused while a capital entry references the account.
- v2 makes accounts journal-scoped, replaces `clearAccount` with
  `deleteAccount`, requires an existing account for import, and requires an
  account id on capital entries.

## Derived values

Standard definitions, computed for the **closed quantity only** so a partly
closed trade does not report against capital it never committed.

```text
entryQuantity = Σ fills where side is the opening side
exitQuantity  = Σ fills where side is the closing side
openQuantity  = entryQuantity − exitQuantity        (floored at 0)
avgEntryPrice = Σ(entry qty × price) / entryQuantity
avgExitPrice  = Σ(exit qty × price) / exitQuantity

grossPnl = (Σ exit qty × price − Σ entry qty × price) × sign
           sign = +1 for long, −1 for short
fees     = entry fees × closedQuantity / entryQuantity + exit fees
netPnl   = grossPnl − fees
returnPct = netPnl / closedEntryValue × 100
            closedEntryValue = avgEntryPrice × closedQuantity

rMultiple = netPnl / |(avgEntryPrice − stopLoss) × closedQuantity|
            null when stopLoss is null or equals avgEntryPrice

closedQuantity = min(entryQuantity, exitQuantity)
status = "open"      when openQuantity > 0
         "win"       when netPnl > 0
         "loss"      when netPnl < 0
         "breakeven" otherwise
```

Two rules that are easy to get wrong:

- A **short** enters with sells. Every sign in the formulas above flips, which is
  why the direction is stored rather than inferred from the first fill.
- A trade whose entries total 100 and exits total 40 is **open**, even though it
  has a realised P&L. `netPnl` covers the 40, `openQuantity` is 60, and the
  status is `open`.

Entry fees are prorated to the closed quantity. An open trade with no exits has
no realised fees and `netPnl` is zero; the entry fees stay attached to the open
remainder.

## Capital ledger and NAV

Trade P&L alone cannot answer "how did the portfolio perform?" when money is
added or removed. The capital ledger supplies the denominator, and NAV
unitization makes deposits and withdrawals neutral to the return.

Full design: [Journal capital ledger and NAV performance](../architecture/journal-capital.md).

```ts
type CapitalEventType =
  "initial_balance" | "deposit" | "withdrawal" | "charges" | "carried_forward_pnl";

interface CapitalEntry {
  id: string;
  journalId: string;
  /** Journal account that received or paid the cash. Required for new entries. */
  accountId: string;
  eventType: CapitalEventType;
  amount: number; // positive except carried_forward_pnl, which is signed
  at: number;
  notes: string;
  createdAt: number;
}

interface CapitalInput {
  eventType: CapitalEventType;
  amount: number;
  at: number;
  notes: string;
  /** Must be an account in the active journal. */
  accountId: string;
}

interface PerformanceQuery {
  since?: number | null; // period start; null/absent means all time
  until?: number; // period end; defaults to now and never exceeds it
  now?: number; // all-time end
}
```

NAV starts at 100 on the first funding entry. Units are the only derived
quantity the capital ledger owns:

```text
initial_balance: capital = amount; units = amount / 100; NAV = 100
deposit:         capital += amount; units += amount / NAV
withdrawal:      capital −= amount; units −= amount / NAV
charges:         capital −= amount; NAV = capital / units
carried_forward: capital += signed amount; NAV = capital / units
closed trade:    capital += netPnl; NAV = capital / units

TWR return = end NAV / start NAV − 1
drawdown   = (peak NAV − NAV) / peak NAV
```

Deposits and withdrawals therefore leave the return unchanged. Charges and P&L
change NAV without changing the unit count. Drawdown is measured on NAV, not raw
capital, so a deposit cannot hide it.

`performance` also returns `xirrPct`, the annual money-weighted return from dated
external flows. Deposits are negative cash flows, withdrawals positive, and
closing equity positive. Charges and carried-forward P&L are performance, not
external flows.

`until` ends the period at that instant. `allTime` still runs to `now`; only the
period slice is capped. A custom range uses IST date-times; a date-only value
means the start of day for From and 23:59 for To.

```ts
interface CapitalSummary {
  hasCapital: boolean;
  allTime: {
    startingCapital: number;
    currentCapital: number;
    nav: number;
    returnPct: number;
    totalDeposits: number;
    totalWithdrawals: number;
    netInflows: number;
    grossPnl: number;
    tradeFees: number;
    capitalCharges: number;
    totalCharges: number;
    carriedForwardPnl: number;
    netPnl: number;
    peakNav: number;
    maxDrawdownPct: number;
    currentDrawdownPct: number;
    xirrPct: number | null;
  };
  period: {
    startingCapital: number;
    endingCapital: number;
    startingNav: number;
    endingNav: number;
    /** NAV time-weighted return. */
    returnPct: number;
    /** Gross P&L over starting capital, including carried-forward P&L. */
    grossReturnPct: number;
    netInflows: number;
    grossPnl: number;
    carriedForwardPnl: number;
    charges: number;
    netPnl: number;
    drawdownPct: number;
    closedTrades: number;
    winningTrades: number;
    losingTrades: number;
    winRate: number;
    xirrPct: number | null;
  };
  tradeMetrics: Record<
    string,
    {
      capitalAtEntry: number;
      peakPositionValue: number;
      allocationPct: number;
      rocPct: number;
    }
  >;
}
```

`performance` always covers the full active journal. A table filter must not
change the denominator.

- Only fully closed trades move NAV. Unrealised P&L stays in the separate
  `Unrealised` metric.
- A trade that closes before the first funding event is ignored for NAV.
  `carried_forward_pnl` exists for history before Atlas.
- One `initial_balance` per journal, and it must be the first event. Delete it
  first to replace it.
- XIRR is `null` when there is no positive and negative flow, when every flow
  shares one date, or when the ledger spans less than 30 days. Annualising a few
  days of flows produces meaningless numbers.
- Every new capital entry names an account from the active journal. There is no
  "all accounts / unspecified" choice.
- A legacy entry written before accounts were required may have an empty account
  id. It is shown as **Unassigned**, is never silently reassigned, and does not
  block account management.

## Manual entry

The trade editor holds:

- **Symbol** — search-as-you-type, see below.
- **Direction** — long or short.
- **Executions** — one list, rows of side, quantity, price, date-time, and fee.
  Add a row, remove a row. For a long, buys are entries and sells are exits; for
  a short, the reverse. The role is never stored, so it cannot disagree with the
  direction.
- **Notes**, **tags**, **stop-loss**, **target**.

Validation before save: at least one fill, every fill has a positive quantity and
a non-negative price, exits never exceed entries in total, and a stop-loss on a
long must be below the average entry (above it on a short). The last rule is a
warning, not a block — traders do move stops past entry.

## Symbol selection

`{ exchange, tradingSymbol }`, chosen from the host's symbol search as the trader
types. The picker uses `window.atlasSymbols.searchSymbols`, so results come from
the same datafeed the chart uses. Free text is accepted when the chart is absent
or the search returns nothing, stored with the exchange the trader typed.

The stored pair is what makes the later chart-marker feature a direct hand-off.

## Accounts and executions

A journal may hold several broker accounts. Accounts belong to the journal, not
to the extension as a whole.

- Create an account from the Journal overflow: broker type, display label, client
  id. The same broker client id can be used in two journals because the stored
  account id includes the journal.
- The account list is shared by the Executions tab, the import picker, and the
  capital ledger.
- Importing a tradebook requires one of those accounts. Import never creates an
  account as a side effect.
- Fills from another journal's accounts never enter the active journal's
  projection.
- Accounts are provenance, not a second scorecard. Trades, NAV, TWR, XIRR,
  drawdown, and totals are unified across every account in the journal.
- A capital entry names the account that received or paid the cash. Removing an
  account is refused while a capital entry references it.

The CSV adapter is chosen from the account's broker. Today the registered
tradebook adapter is **Zerodha Console**; an account for another broker can still
exist, but import is disabled until that broker's adapter is registered.

## Import

CSV import and the execution ledger remain in the widget under the **Executions**
tab.

- Import creates executions and an import record for an existing account. It
  creates no trades directly.
- A successful import refreshes the trade projection, performance strip, and
  Executions tab immediately. **Done** only closes the dialog; closing with the
  X cannot leave stale data.
- Imported trades are a projection over the active journal's executions.
- The account picker and the capital account picker show the same list.
- Adding a second broker does not split the metrics; it only adds provenance.

```ts
interface CommitImportInput {
  accountId: string; // stored journal account id
  fileName: string;
  raw: string;
  executions: ParsedExecution[];
  errors: ParseError[];
  totalRows: number;
}
```

`parse({ adapterId, content })` is pure and writes nothing. `commitImport`
validates that `accountId` belongs to the active journal, stamps every execution
with that account, and derives the import record's broker from the account.

### Derived, never stored

Imported trades are a projection over executions. `listTrades` runs it on every
call, at the journal's policy, and appends manual trades. Only journals, manual
trades, and grouping overrides are persisted.

### Grouping fills into trades

An import can be turned into trades in one step. Fills are **aggregated by order
id**, the running position decides which orders are entries and which are exits,
and the matching engine pairs them with `fifo`, `lifo`, or `wavg`. A trade runs
from flat to flat; a sign flip starts the next one.

- Direction comes from the first order: a buy opens a long, a sell opens a short.
  With no prior position, everything defaults to long.
- The trade id is the engine's stable trade key, so re-importing the same fills
  creates nothing. Grouping is idempotent.
- Imported trades are `source: "imported"` and remember the account and the
  source execution ids on each fill. Hand-written trades stay `manual`.
- **Merge** combines trades that share account, symbol, and direction into one
  trade, even when the combined fills close and reopen in between. **Split**
  separates chosen fills into a second trade. Both are corrections to the machine's
  grouping, not edits to the fills.

### Chart markers

Clicking a trade's symbol draws every fill; clicking a consolidated order leg in
the expanded panel draws every fill in that order. Repeating the same click
clears the markers.

- Each shape is set with the fill's exact timestamp in seconds, not a bar index, so
  the same clock time is used at every interval. On a coarser interval, fills that
  share a bar keep their own prices on that bar.
- One host execution shape per fill: buy up and green, sell down and red, labelled
  `Side quantity at price` (for example `Buy 4,000 at 62.55`). The tooltip adds
  `Entry` or `Exit`. Short trades need no special case; the arrow follows the
  fill side.
- The chart switches to the trade's symbol when it is showing another one, then
  frames the fills with a ten-percent pad (five-minute floor, one-day cap).
- Every draw command clears what is on the chart first, then draws the requested
  set. Repeating the same command clears instead of redrawing, so a symbol click or
  an execution click toggles.
- The host drops execution shapes when the interval changes. Atlas does not track
  the timeframe; clicking the trade or fill again redraws them.
- Shapes come from `createExecutionShape()` and are removed with the shape's own
  `remove()` on the next draw command or page teardown. User drawings are never
  touched.
- The host surface is `createExecutionShape`, `setSymbol`, and
  `setVisibleRange` on `window.__atlas_tv.activeChart()`.

## Storage and transport

Both ledgers live in `chrome.storage.local`, reached from the page through the
[Storage API](storage.md):

| Key                           | Holds                                                   |
| ----------------------------- | ------------------------------------------------------- |
| `atlas.journal.v2.ledger`     | journals, trades, overrides, capital ledger             |
| `atlas.journal.v2.executions` | accounts (journal-scoped), executions, imports, raw CSV |

Two keys, not one: a trade edit rewrites the trade ledger only, so it never
touches megabytes of imported fills. Each key is written whole, which makes every
save atomic, and both are serialised through one queue per ledger.

The execution ledger is version 3. An older account record has no `journalId` or
`label`; it is adopted by the active journal on first read, its label defaults to
the client id, and its existing account and execution ids are kept. New accounts
receive a journal-scoped id. A legacy account's fills never move to another
journal.

The service worker is not in this path.

## State ownership

- **Persisted**: trades, fills inside them, journals, capital entries, and the
  journal's broker accounts; and separately, those accounts' executions and import
  records.
- **Derived**: every `TradeSummary` field, every total, and every NAV, TWR,
  XIRR, drawdown, allocation, and ROC value. Never written. Metrics are always
  unified across all accounts in the active journal.
- **Runtime**: the active journal id, the list query, and the open editor. Losing
  any of these changes no stored fact.

Page settings — sort, filters, active tab, period, columns — live under
`atlas.journal.v1.settings` in `chrome.storage.local` through the
[Storage API](storage.md). The two ledgers stay in local.

## Widget behavior

One page in the host widget bar, titled **Journal**, with two tabs.

- **Trades** — a performance strip, totals, then a table of trades. Clicking a
  symbol expands the row to its consolidated order legs, grouped by order id with
  side, quantity, average price, total value, fill count, and execution time.
- **Executions** — journal accounts, their fills, import history, and account
  removal.

The period strip holds the presets (1W, 1M, 3M, 6M, 1Y, YTD, All), with a
range control on the right. The control opens From/To IST date-time inputs and
stays collapsed otherwise. Applying a range filters both the table and the
performance strip to that inclusive range, and the control then reads
**Custom**. Custom is never listed with the presets. The period ends at the
selected To time, not at today, when the range is in the past.

The performance strip uses the terminal metric format for the selected period:

| Card                    | Value                             | Badge / subtext                     |
| ----------------------- | --------------------------------- | ----------------------------------- |
| Gross P&L (Trades)      | trade gross + carried-forward P&L | gross ÷ starting capital; CF amount |
| Net P&L (Post-Fees)     | gross − fees and capital charges  | NAV TWR; charges                    |
| Total Portfolio Capital | current journal equity            | Unified all accounts                |
| Win Rate                | wins ÷ closed trades              | winning / closed                    |
| Max Drawdown            | peak-to-trough NAV drawdown       | open position count                 |

`grossPnl` includes carried-forward P&L, matching the terminal's Gross P&L card.
`netPnl` subtracts trade fees and capital charges once. The Net P&L badge is the
NAV time-weighted return, so deposits and withdrawals do not distort it. A line
below the cards shows NAV, XIRR, and unrealised P&L.

With no capital ledger the strip offers **Set capital** instead of zeroes.

Trade rows show **—** for Net P&L and Return while a trade has no exits. Entry
fees on the open remainder are not realised yet, so an open position does not
show a negative fee-only P&L.

The header has **Capital ledger** (wallet), **New trade**, and on the Executions
tab the Import action. The overflow has **New account**, **New journal**,
**Capital ledger**, and **Import tradebook**.

The account dialog asks for the broker type, a display label, and the client id.
That account then appears in the Executions tab, the import picker, and the
capital ledger. Import is disabled when the selected broker has no CSV adapter;
Zerodha is the registered adapter today.

The capital dialog records starting balance, deposits, withdrawals, charges, and
carried-forward P&L; every entry names an account from the current journal. There
is no "all accounts / unspecified" choice. It shows five summary cards, a
NAV/XIRR line, and the ledger history with delete.

Column tiers, because the host bar is often about 330px wide:

| Tier      | Width   | Columns                                                               |
| --------- | ------- | --------------------------------------------------------------------- |
| `full`    | ≥ 520px | Symbol, Side, Qty, Entry, Exit, Net P&L, Return, Alloc, ROC, Duration |
| `compact` | ≥ 300px | Symbol, Side, Qty, Net P&L, Return                                    |
| `tiny`    | < 300px | Symbol, Qty, Net P&L                                                  |

Alloc and ROC are display-only; sorting by them is deferred. Their values and
the capital-at-entry value also appear in the expanded row.

The empty state offers **New trade**, not an import — the journal works without
a broker.

## Errors

| Condition                      | Behavior                                                          |
| ------------------------------ | ----------------------------------------------------------------- |
| No bridge or worker            | The call rejects after the bridge timeout; the page offers retry. |
| Trade with no fills            | Rejected before any write.                                        |
| Exits exceed entries           | Rejected — the trade would describe a position no broker allows.  |
| Worker restarted mid-edit      | The editor holds the draft; saving is a single write.             |
| Stop-loss on the wrong side    | Allowed, with a warning.                                          |
| Import without an account      | Disabled; add an account from the overflow first.                 |
| Account in another journal     | Rejected — accounts never cross journals.                         |
| Broker without a CSV adapter   | Import disabled; the account still exists for provenance.         |
| Remove an account with capital | Rejected; delete the capital entries first.                       |
| Duplicate broker and client id | Returns the existing account in that journal.                     |

## Non-goals

- Broker authentication, API keys, and live position sync.
- Orders, positions, holdings, margins, and tax P&L.
- Per-account P&L, NAV, win rate, or a broker scorecard. Accounts are provenance;
  journal metrics are unified.
- Instrument metadata: asset type, contract multiplier, expiry, strike.
- Attachments, screenshots, and a strategy/playbook library.
- Currency conversion. Amounts are INR.
- Open-position marks in historical NAV; current unrealised is a separate metric.

## Parked work

### Linking a manual trade to fills

A manual trade is the trader's own record. Attaching it to broker fills needs a
collision rule and an undo; the fill already knows its account and execution id,
so the join is possible without inventing a new field.

### Trade page extras

A playbook/strategy link, attachments, and a 1–5 rating are deferred — they need
libraries and file storage.

### Other

- A viewport overlay that covers the whole broker page.
- JSON, XLSX, and live-API ingestion.

## Delivery

- Journal primitive: stored trades, manual entry, fills, derived summaries.
- Execution ledger and CSV ingestion.
- Journal-scoped broker accounts, explicit account creation, shared account list
  across the Executions tab, import picker, and capital ledger.
- Import requires an existing account; fills never cross journals.
- Capital ledger and NAV/XIRR performance, with every entry assigned to an
  account while metrics stay unified.
- Chart markers and merge/split corrections.
