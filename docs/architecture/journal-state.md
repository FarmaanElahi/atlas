# Journal state and derivation

This document defines where journal state lives, which parts are stored, which
parts are computed, and why. It is the ownership model behind
`docs/api/journal.md`; the API document states the contract, this one states the
reasoning.

The short version: **executions are the only stored trade fact, and trades are a
view.**

## Why this shape

A trades list looks like a table of records. It is not. Every row is a pairing
decision made by a rule — which entry matched which exit — and that rule is
user-configurable. Storing rows would mean storing one interpretation of a
dataset and then re-interpreting it every time the rule changes, with each
reinterpretation a migration.

Storing fills and deriving rows instead gives three properties for free:

1. **Policy is a setting, not a schema.** Switching FIFO to WAVG recomputes and
   invalidates a memo. Nothing is rewritten.
2. **Parser fixes are replayable.** The raw export is retained, so a corrected
   adapter re-derives instead of asking the trader to export again.
3. **The audit trail is real.** Every trade points at the executions it came
   from, so a disputed P&L number is traceable to rows.

The cost is computation on every read. For thousands of fills that is
milliseconds, and it happens in the service worker, not on the render path.

## Ownership model

```text
Journal                       (stored: policy, name)
  │
  ├── BrokerAccount[]         (stored: { broker, accountId })
  │     │
  │     └── Execution[]       (stored: immutable ledger, deduped by
  │         │                  accountId + brokerTradeId)
  │         │
  │         ▼
  │     MatchingEngine        (per account, per journal policy)
  │         │
  │         ▼
  │     Trade[] + TradeLeg[]  (derived on demand, never stored)
  │
  └── ImportRecord[]          (stored: audit + retained raw CSV)
        │
        └── Annotation        (stored: { tradeKey, notes })
```

Matching is scoped to one account. The journal's unified list concatenates
per-account results and totals them; it never nets account A's entry against
account B's exit. Accounts are separate books, and a cross-account pairing would
produce P&L that reconciles against no broker statement.

## Store ownership

`JournalStore` in the service worker owns:

- `journals: Map<string, Journal>`
- `accounts: Map<string, BrokerAccount>` keyed by generated id
- `executions` keyed by `accountId + brokerTradeId`
- `annotations` keyed by `tradeKey`
- `imports` keyed by import id, including the raw CSV text
- the derivation memo, keyed by `(journalId, policy, datasetVersion)`

It is the only code that writes journal state. The page reads through
`window.atlasJournal` and holds no authoritative copy.

`datasetVersion` is a monotonically increasing counter bumped by any write that
changes the input to derivation: `commitImport`, `clearAccount`, and
`setMatchingPolicy`. It is how the memo knows it is stale without diffing data.

## Storage location

IndexedDB, in the service worker, under the extension origin.

Three alternatives, each rejected for a specific reason:

| Option                          | Why not                                                                                                                     |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `chrome.storage.sync`           | Roughly 100 KB total and 8 KB per item. A single year of executions exceeds this. It is also sync, which is not wanted yet. |
| `chrome.storage.local`          | 10 MB default, and every write re-serialises a whole value. Works for settings, wrong for an append-heavy ledger.           |
| IndexedDB in the content script | Same API, but the bytes land in the **broker page's origin**, where the site can read the trader's entire history.          |

The service worker is the only context that owns the extension origin. It is
also where cross-origin and privileged work already lives, and it survives page
navigation.

Two consequences follow:

- **No call may depend on worker memory from a previous call.** The worker is
  terminated routinely. Previews are computed in the page for this reason; the
  memo is an optimisation that is allowed to vanish.
- **The manifest needs `unlimitedStorage`.** Without it the origin quota is a
  fraction of available disk. The permission adds no user-facing warning.

Preferences stay in `chrome.storage.local` through the existing
[Storage API](../api/storage.md): column visibility, widths, sort, period, and
account filter. They are small, they change on every interaction, and they are
not facts about trades.

## Ledger and projection

Writes and reads are separated by a hard line:

- `commitImport` appends executions and bumps `datasetVersion`. It never deletes
  and never mutates an existing row.
- `clearAccount` removes an account and everything hanging off it. This is the
  only destructive path, and it is scoped to one account, never to a journal or
  the ledger as a whole.
- `listTrades` reads no stored trade. It loads the account's executions, runs the
  journal's engine, and returns rows plus filter-aware totals.

`setMatchingPolicy` is a write to the journal record and an increment of
`datasetVersion`. It touches no execution.

## Deduplication

Identity is `(accountId, brokerTradeId)`, where `accountId` is the account record
id `${broker}:${accountId}`. The broker prefix means the same client id at two
brokers can never collide.

- `accountId` is derived from the trader's stable broker identifier, entered once
  per account. `addAccount` returns the existing record for a repeat identifier.
- `brokerTradeId` is the broker's execution id. When an export omits it, the
  adapter synthesises one from
  `${symbol}-${executedAt}-${order_id}-${quantity}-${price}`, which is stable for
  the same export and distinct for genuinely separate fills.

Imports are additive. Overlapping export ranges — last week, then last month —
are the normal case, not an error, and the overlap is reported as `duplicates`
rather than rejected.

A mistyped `accountId` creates a second account with its own book. This is
visible and removable, and it is the right failure: silently merging two
accounts would corrupt both.

## Replay

Each import stores its raw CSV text next to the parsed result. A parser fix can
therefore re-run against the original bytes and upsert, upgrading existing rows
in place. The alternative — asking the trader to re-export — fails precisely when
the data is old or the broker changed its export format.

Replay is safe because upsert is keyed on broker identity, not insertion order.

## Matching invariants

These hold for every policy and are the names of the tests:

- Two accounts never share a bucket.
- Intraday and delivery never share a bucket, and `unknown` is its own bucket.
  The console tradebook has no product column, so its rows are all `unknown`,
  which is a single symbol-level bucket — the same grouping a broker's own FIFO
  report uses.
- Quantity is always positive; direction comes from the opening fill's side.
- A sign flip at one execution closes a trade and opens another.
- A partial exit leaves `openQuantity > 0` and realises only the closed portion.
- A trade's `netPnl` equals the sum of its realised legs minus fees.
- Re-deriving without a write returns identical rows.

## State ownership

| State                      | Owner                  | Persisted | Lost when                          |
| -------------------------- | ---------------------- | --------- | ---------------------------------- |
| Journals, accounts         | worker store           | yes (IDB) | never                              |
| Executions                 | worker store           | yes (IDB) | account cleared                    |
| Import records, raw CSV    | worker store           | yes (IDB) | account cleared                    |
| Annotations                | worker store           | yes (IDB) | account cleared, or trade re-keyed |
| Trades, legs, totals       | derivation             | no        | every read, by design              |
| Derivation memo            | worker                 | no        | worker termination                 |
| Import preview             | page                   | no        | dialog close                       |
| Column and filter settings | page → `storage.local` | yes       | never                              |

Annotations survive re-derivation because `tradeKey` is rebuild-stable. They do
not survive a policy change that re-keys a trade, which is why note loss is
confined to the trades whose interpretation changed.

### Crossing the bridge

Page state is reactive, and reactive state is proxied. A proxy cannot be
structured-cloned, so passing it to `postMessage` throws
`[object Object] could not be cloned`. Every bridge call must carry a snapshot,
not the live state object. This applies to settings writes, trade queries, and
import commits alike.

## Import lifecycle

```text
choose account (existing or new { broker, accountId })
  ▼
read file text                      page
  ▼
adapter.parse(content)              page, pure
  ▼
countExisting(accountId, ids)       worker, read-only
  ▼
preview: rows / duplicates / errors page
  ▼
commitImport({ …raw, executions })  worker, append + bump version
  ▼
memo invalidated → next read re-derives
```

The preview is mandatory. It is the only point where a trader sees how many rows
were understood before anything is written.

## Failure behaviour

- A worker restart during a preview loses nothing, because the preview is
  client-side.
- A worker restart after a commit loses only the memo.
- Executions are written first and their audit record second. A worker death
  between the two leaves rows without an audit entry; a re-import repairs it,
  because the rows dedupe and the record is written.
- An account with zero executions renders as empty, not as an error.
- A missing bridge rejects the call and the widget offers a retry; no local
  fallback store is invented, because a second source of truth is worse than an
  error.

## Implementation order

1. Types, `TradebookAdapter` registry, Zerodha adapter, parser tests.
2. Matching engines with the invariant tests.
3. IndexedDB store, dedup, `datasetVersion`.
4. Worker action handler and content-script bridge.
5. `JournalApi` client and `window.atlasJournal`.
6. Summary widget and its settings.
7. Full-size journal page.
8. Chart markers, behind their own contract.

## Implementation status

- [x] Domain types and the `MatchingEngine` contract.
- [x] `TradebookAdapter` registry and the Zerodha CSV parser.
- [x] FIFO, LIFO, and weighted-average engines with the invariant tests.
- [x] `JournalStore` orchestration: accounts, import, dedup, `datasetVersion`.
- [x] IndexedDB persistence under the extension origin.
- [x] Worker action handler, content-script bridge, `window.atlasJournal`.
- [x] `unlimitedStorage` in the manifest.
- [x] Journal page: trades table, metrics, account filter, import flow,
      executions audit, clear account, persisted settings.
- [ ] Notes, tags, stop-loss, and target editing.
- [ ] Entry and exit markers on the chart.

IndexedDB itself is not unit-tested: jsdom has no implementation and the repo
carries no fake. The store is tested against an in-memory `JournalPersistence`,
and the real database is verified in Chrome. That split is deliberate — the
persistence layer is thin, and a fake would test the fake.

Verified in Chrome for Testing on `tv.dhan.co`, headed, with synthetic rows:
`window.atlasJournal` resolves, a CSV imported through the dialog previewed 4
executions, the commit produced 2 trades at +200 net with a 50% win rate, the
executions tab listed the 4 fills and the import record, the account filter and
sort persisted across a reload, and clearing the account returned the journal to
zero. No console errors.

## Parked

- Notes, tags, stop-loss, and target editing. `Annotation` and its rebuild-stable
  `tradeKey` already exist.
- Viewport overlay over the whole broker page. This is a new injection target
  with its own stacking, focus, and teardown rules, and it should not be a side
  effect of a trades feature.
- Entry and exit markers on the chart. `Trade.symbol` is already the
  `{ exchange, tradingSymbol }` pair, so the
  [Platform Symbols](../api/platform-symbols.md) hand-off needs no re-parsing;
  what is missing is a chart-graphics surface.
- Multi-journal user interface. The model already supports several journals; only
  the active one is exposed.
- JSON, XLSX, and live-API ingestion.
