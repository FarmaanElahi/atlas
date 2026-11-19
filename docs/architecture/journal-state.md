# Journal state and derivation

This document defines where journal state lives, which parts are stored, and
which parts are computed. It is the ownership model behind
`docs/api/journal.md`.

The short version: **a trade is stored exactly as the trader wrote it, and every
number on screen is derived from those fills.**

## Why this shape

A trading journal is a record of decisions, not a copy of the broker. The
trader's vocabulary is entry, exit, long, short, risk — not order id, exchange
segment, or fill sequence.

So the stored unit is the trade:

1. **The journal works with no broker.** A trade needs a symbol, a direction, and
   at least one fill. No login, no account, no import.
2. **Corrections cost nothing.** Average price, P&L, return, R, and status are
   recomputed on every read, so fixing a definition is a code change, not a data
   migration.
3. **Broker data stays evidence.** Executions live in their own store, reached by
   their own screen. They do not create trades and nothing joins them yet.

## Ownership model

```text
Journal                       (stored: name)
  │
  ├── Trade[]                 (stored: symbol, direction, fills, notes,
  │     │                      tags, stop, target)
  │     │
  │     └── TradeFill[]       (stored inside the trade; side is a role)
  │
  ├── BrokerAccount[]         (stored: { broker, accountId })
  │     │
  │     └── Execution[]       (stored: the CSV ledger, unlinked to trades)
  │
  └── ImportRecord[]          (stored: audit + retained raw CSV)
```

A journal may hold several broker accounts. An account owns executions; a trade
belongs to the journal. That is why `Trade` has no `accountId`.

## Entry and exit are roles, not records

A fill stores `side: "buy" | "sell"`. The trade stores `direction:
"long" | "short"`. The role follows:

| Direction | Entry fills | Exit fills |
| --------- | ----------- | ---------- |
| `long`    | buys        | sells      |
| `short`   | sells       | buys       |

Nothing stores "this fill is an entry". Flipping the direction flips every role,
which is why the record cannot hold a contradiction such as two entries on a
short with no exits.

## Derived values

For the closed quantity only, so a half-closed trade does not report against
capital it never committed:

```text
closedQuantity = min(total entries, total exits)
openQuantity   = total entries − total exits        (floored at 0)
avgEntryPrice  = Σ(entry qty × price) / entry qty
avgExitPrice   = Σ(exit qty × price) / exit qty
grossPnl       = (Σ exit value − Σ entry value) × sign   (+1 long, −1 short)
netPnl         = grossPnl − Σ fees
returnPct      = netPnl / (avgEntryPrice × closedQuantity) × 100
rMultiple      = netPnl / |(avgEntryPrice − stopLoss) × closedQuantity|
status         = open while openQuantity > 0, else win / loss / breakeven
```

Two invariants that the tests name:

- A short flips every sign, because its entry is a sell.
- A trade with 100 entered and 40 exited is **open** with a realised P&L of the 40. It is never marked closed.

## Storage location

The ledger lives in `chrome.storage.local` under one key,
`atlas.journal.v2.ledger`, reached through the existing [Storage API](../api/storage.md).

```ts
{
  version: 2,
  meta:     { activeJournalId, datasetVersion },
  journals: Journal[],
  trades:   Trade[],
}
```

Why not IndexedDB: the ledger is a few hundred KB of authored records, not a
stream of ticks. One key means one atomic write — a save lands whole or not at
all — and it removes the service worker, the schema version, and the object
stores from the data path entirely. The worker stays responsible for the CSV
execution ledger, which is the bulky, append-heavy half.

Two consequences:

- **Writes are serialised.** `chrome.storage` makes each `set` atomic, but a
  read-modify-write can still interleave, so all ledger operations go through one
  queue.
- **The whole ledger is rewritten per change.** At a few hundred trades that is
  low single-digit milliseconds. It would be the wrong shape at tens of
  thousands, which is where executions already differ and stay out.

Preferences keep their own keys in the same area, through the same API.

## Write rules

- `createTrade` requires at least one fill and at least one entry. A trade with
  no fills has no entry price and no meaning.
- `updateTrade` replaces the record and preserves `id`, `journalId`, and
  `createdAt`. Fills keep their ids, so an edit does not renumber them.
- `deleteTrade` is a hard delete of one trade. It touches no execution and no
  import record.
- Exits may not exceed entries. That is the only arithmetic rule enforced on
  write; everything else is a warning.

## Crossing the bridge

Page state is reactive, and reactive state is proxied. A proxy cannot be
structured-cloned, so passing it to `postMessage` throws
`[object Object] could not be cloned`. Every bridge call carries a snapshot:
settings writes, trade queries, and trade saves alike. This is also recorded as a
shared constraint in `docs/architecture.md`.

## State ownership

| State                    | Owner                  | Persisted | Lost when             |
| ------------------------ | ---------------------- | --------- | --------------------- |
| Journals                 | worker store           | yes (IDB) | never                 |
| Trades and their fills   | worker store           | yes (IDB) | trade deleted         |
| Accounts                 | worker store           | yes (IDB) | account cleared       |
| Executions, import rows  | worker store           | yes (IDB) | account cleared       |
| Summaries and totals     | derivation             | no        | every read, by design |
| Editor draft             | page                   | no        | editor closed         |
| Sort, filter, active tab | page → `storage.local` | yes       | never                 |

## Import boundary

CSV import and the execution ledger remain in the widget, and stay deliberately
unlinked:

- Import writes executions and an import record. It creates no trade.
- The journal never reads executions.
- Linking fills to a trade — TradeZella-style grouping — is parked. When it
  arrives, the fill already knows its account and execution id, so provenance is
  added to the trade rather than a field invented now.

## Implementation status

- [x] Trade record, fills, and derived summaries.
- [x] Trade store: create, update, delete, list, filter, sort.
- [x] Manual editor with symbol search, direction, fills, notes, tags, stop, target.
- [x] Row expansion showing entry and exit fills.
- [x] Separate execution ledger and CSV import, unlinked.
- [x] `unlimitedStorage`, `$state.snapshot` at the bridge boundary.
- [ ] Linking executions to trades.
- [ ] Entry and exit markers on the chart.

IndexedDB itself is not unit-tested: jsdom has no implementation and the repo
carries no fake. The store is tested against an in-memory `JournalPersistence`,
and the real database is verified in Chrome.

Verified on `tv.dhan.co`, headed, with synthetic data: a trade with two fills
saved from the editor, listed as `RELIANCE Long 10 +₹100.00 +10.00%`, expanded to
`Entry 10 @ 100` and `Exit 10 @ 110`, and deleted again. No console errors, no
clipped cells at 336px.

## Parked

- Linking executions to trades.
- Entry and exit markers on the chart. `Trade.symbol` is already the
  `{ exchange, tradingSymbol }` pair, so the hand-off needs no re-parsing; what is
  missing is a chart-graphics surface.
- Playbook/strategy links, attachments, and per-trade rating.
- Multi-journal user interface. The model supports several journals; the UI
  exposes the active one.
- A viewport overlay that covers the whole broker page.
