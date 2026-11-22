# Journal architecture

Status: **canonical** — implemented in `feat/journal-ledger`.

This document states what the journal is, what is stored, what is derived, and
how the parts fit. Code follows this document; where they disagree, the document
is wrong and must be changed in the same commit.

## What this is

A trading journal inside the Atlas chart widget.

The trader writes trades by hand, and can import broker fills. Both end up in one
list. The list is a **projection**: broker fills are grouped into trades on every
read, never stored as trades. Only two things are authored and kept: manual
trades, and corrections to how fills group.

The journal is broker-agnostic. Nothing here requires a broker login, an
instrument master, or a network call.

## Vocabulary

| Term         | Meaning                                                                      |
| ------------ | ---------------------------------------------------------------------------- |
| Journal      | The book. Owns its trades' grouping and its matching policy.                 |
| Account      | A broker book inside the journal. Owns executions. Never owns trades.        |
| Execution    | One immutable broker fill. The only trade-shaped fact imported from outside. |
| Order        | Executions sharing an order id. The unit that plays entry or exit.           |
| Trade        | A round-trip projection, derived from orders. Not stored.                    |
| Manual trade | A trade the trader wrote. Stored, because nothing else could reproduce it.   |
| Override     | A stored correction that claims executions and regroups them.                |
| Policy       | `fifo`, `lifo`, or `wavg`. Journal-level, applied on every read.             |

## Ownership

```text
Journal                        stored: name, policy
  │
  ├── ManualTrade[]            stored: the trader's own records
  │
  ├── Override[]               stored: claimed execution ids + groups
  │
  └── BrokerAccount[]          stored: broker, client id
        │
        └── Execution[]        stored: the immutable fill ledger
```

The decisive rule: **an account owns fills, a journal owns trades.** A trade has
no account field. When a derived trade needs provenance it takes it from the
executions it was built from.

## Derivation

Every read of the trade list runs this pipeline.

```text
executions
  │  group by account                 (never cross accounts)
  ▼
per-account buckets
  │  aggregate fills by order id      (one order = one entry or exit unit)
  ▼
orders, oldest first
  │  running position decides role:
  │    first order → direction from its side, long unless it is a sell
  │    same side    → entry
  │    other side   → exit
  ▼
lots consumed by the journal policy
  ▼
trades (flat-to-flat, plus overrides)
  ▼
manual trades
  ▼
summaries, filters, sort, totals
```

### Trade boundary

A trade runs until the position is flat: **cumulative entries equal cumulative
exits**. The next order then starts a new trade by default. A first sell opens a
short; anything else opens a long.

Merge and split can overrule that default, but only for derived trades.

### Matched lots

The boundary says when a trade ends; the policy says which lots it consumed to
get there. On a partial exit the trade consumes lots **in policy order**, and the
quantity consumed carries that lot's cost — which is what the open remainder's
basis and the trade's realised P&L are computed from.

Ladder: buy 10@100, buy 10@120, sell 10@130.

| Policy | Closed trade    | Remaining open |
| ------ | --------------- | -------------- |
| `fifo` | 10 @ 100 → +300 | 10 @ 120       |
| `lifo` | 10 @ 120 → +100 | 10 @ 100       |
| `wavg` | 10 @ 110 → +200 | 10 @ 110       |

One consequence has to be stated plainly, because it is arithmetic, not a
choice: **for a trade that is fully closed, all three policies produce the same
realised P&L.** At flat, every entry has been consumed by some exit, so the total
is total exit value minus total entry value.

The policy therefore changes exactly two things:

- the cost basis of the **open remainder**, and
- which entries are attributed to an exit while the trade is still open.

If a trade is one flat-to-flat run, a closed trade cannot distinguish the three
policies. Making closed trades policy-sensitive requires a different grouping
unit: one trade per exit, so each exit closes only the lots it consumed.

### Derived values

For the closed quantity only.

```text
grossPnl  = (Σ exit value − Σ consumed entry value) × sign   (+1 long, −1 short)
netPnl    = grossPnl − Σ fees
returnPct = netPnl / consumed entry value × 100
rMultiple = netPnl / |(avgEntry − stopLoss) × closedQuantity|   (when a stop exists)
status    = open while it has remaining quantity, else win / loss / breakeven
```

## Policy

One policy per journal. Changing it re-derives the whole list on the next read.
Nothing is rewritten and no migration runs.

The policy is a setting on the journal, not a per-trade attribute. Its selector
lives in the overflow menu under **Execution**, which shows the journal's current
default beside the label.

## Merge and split

Auto-grouping is a guess, so it must be correctable. A correction is stored as an
override, not as a trade.

**Only derived trades can be merged or split.** A manual trade is the trader's
own record; there are no fills to regroup and no automatic choice to overrule, so
it carries no merge or split action.

```ts
interface Override {
  id: string;
  journalId: string;
  executionIds: string[]; // everything this correction claims
  groups: string[][]; // each group becomes one trade
}
```

Applying: derived trades whose executions are entirely inside `executionIds` are
dropped, then each group becomes exactly one trade. A group is one trade even when
its fills go flat and reopen, because the trader said those fills belong together;
splitting it back is a separate correction.

Consequences:

- **Merge** = claim the executions of two or more trades, one group. The result is
  one trade, regardless of how many round trips the combined fills contain.
- **Split** = claim one trade's executions, two groups.
- Overrides key on **execution ids**, not trade ids, so a policy change or a new
  import cannot orphan a correction.
- A new override that is fully contained in an existing claim replaces it, so
  corrections never stack into contradictions.

## Storage

`chrome.storage.local`, through the existing Storage API and its page bridge.
No IndexedDB and no service worker in the write path.

| Key                           | Holds                                       |
| ----------------------------- | ------------------------------------------- |
| `atlas.journal.v2.ledger`     | journals, manual trades, overrides, capital |
| `atlas.journal.v2.executions` | accounts, executions, imports, raw CSV      |

Two keys because a trade edit must never rewrite megabytes of fills. Each key is
written whole — one atomic `set` per save — and each ledger serialises its
operations through one queue so a read-modify-write cannot interleave.

Both records carry `version`. A shape change bumps it and migrates on read, not
by rewriting the page while it runs.

Page settings (`atlas.journal.v1.settings`) are a separate key in
`chrome.storage.local`, not in either ledger. They are preferences, not journal
state.

## State ownership

| State                         | Owner              | Persisted | Lost when             |
| ----------------------------- | ------------------ | --------- | --------------------- |
| Journals, policy              | ledger             | yes       | never                 |
| Manual trades                 | ledger             | yes       | trade deleted         |
| Overrides                     | ledger             | yes       | correction removed    |
| Capital entries               | ledger             | yes       | entry deleted         |
| Accounts, executions, imports | execution ledger   | yes       | account cleared       |
| Derived trades and totals     | projection         | no        | every read, by design |
| NAV, TWR, XIRR, drawdown      | performance engine | no        | every read, by design |
| Allocation and ROC            | performance engine | no        | every read, by design |
| Sort, filter, active tab      | `StorageApi` prefs | yes       | never                 |

## Surfaces

One widget-bar page, **Journal**.

- Header: journal switcher, Trades/Executions tabs, capital-ledger icon, add-trade
  icon, overflow (new journal, capital ledger, import tradebook, Execution,
  Columns, select trades).
- **Trades** — period strip (1W, 1M, 3M, 6M, 1Y, YTD, All), performance strip
  (Portfolio, NAV return, XIRR, Net P&L, Max DD), realised and unrealised totals,
  table, row expansion into entry/exit fills. Clicking a
  symbol marks every fill on the active chart and frames them; clicking one entry
  or exit row marks just that fill. Repeating the click clears the markers, and
  every draw command clears the previous set first. The chart switches symbol when
  needed. The visible
  columns are chosen under Columns; the symbol always shows, and a set wider than
  the panel scrolls sideways rather than dropping a column. Alloc and ROC are
  full-layout, display-only columns. A manual trade
  opens in the editor; an imported trade is read-only apart from merge and split,
  which live behind an overflow toggle so row checkboxes stay hidden by default.
- **Capital dialog** — five cards (starting capital, net inflows, carried-forward
  P&L, total charges, current equity), NAV/TWR/XIRR line, entry form with event
  type, amount, date, linked account, notes, and a history list with delete.
- **Executions** — the separate import path: fills by account, import history,
  clear account.
- Empty states invite the action they need: add a trade, or import a tradebook.

## Invariants

These are the test names.

1. Accounts never share a matching bucket.
2. An order is one entry or one exit; the running position decides, never a flag.
3. A first sell opens a short; anything else opens a long.
4. Policy changes the closed quantity, the realised P&L, and the open remainder.
5. A trade with remaining quantity is `open`, even after realised profit.
6. Re-reading without a write returns identical trades.
7. Re-importing the same fills creates no new trades.
8. An override survives a policy change and a second import.
9. A trade closes when cumulative buys equal cumulative sells.
10. Merge refuses trades from different accounts, symbols, or directions.
11. Split refuses a split that leaves one side empty.
12. Manual trades never offer merge or split.
13. A deposit or withdrawal at the current NAV leaves TWR unchanged.
14. A charge lowers NAV without changing units.
15. Carried-forward P&L is signed and moves NAV without changing units.
16. Drawdown is measured on NAV, not raw capital.
17. A trade before the first funding entry never enters NAV.
18. One starting balance per journal, and it is the first event.
19. XIRR is undefined rather than infinite when flows cannot solve.

## Acceptance

Against `tradebook-BNY989-EQ.csv`, 586 rows:

- parse yields 586 executions and 0 errors;
- the Trades tab lists trades whose count and net P&L are stable across reloads;
- switching `fifo → lifo → wavg` leaves fully closed trades unchanged, changes
  the basis of open trades, and returning to `fifo` restores every number exactly;
- merging two trades leaves one row, and splitting it restores two;
- every one of the above survives a page reload.

## Migration

Today the ledger stores imported trades. They are deleted on first run of the new
version: imported trades are derived from executions, and the fills are still in
the execution ledger. Manual trades and overrides are kept.

The capital ledger arrived in ledger version 4. An older record has no `capital`
array and reads as empty; no rewrite is needed.

## Implemented

- Journals with a policy; the selector sits in the overflow under Execution, and
  trades are re-derived on read.
- Derived trades from executions via order aggregation and matched lots.
- Manual trades stored and editable, never merged or split.
- Overrides for merge and split, persisted and keyed by execution ids.
- Realised and unrealised totals, with live marks from the host quote feed.
- Period filtering over openedAt, persisted with the page settings.
- Column selection in the overflow, one preference shared by every journal and
  saved with the page settings. With no explicit choice, the panel width decides.
- Selection mode in the overflow, off by default.
- Capital ledger: starting balance, deposits, withdrawals, charges, and signed
  carried-forward P&L, with an optional display-only account link.
- NAV unitization, TWR, XIRR, max drawdown, current equity, and capital-adjusted
  net P&L, all derived on read.
- Per-trade capital at entry, peak allocation, and ROC.
- Capital dialog with five summary cards, entry form, and history.

## Out of scope

Chart markers, linking a manual trade to fills, playbook and attachments,
multi-journal UI beyond the switcher, broker logins, non-CSV adapters,
per-account NAV, open-position marks in historical NAV, and instrument metadata.

## Decided

**What is one trade when exits are partial?**

- **Flat-to-flat** (chosen): a trade runs until entries equal exits. The policy
  affects the open portion, not the closed total. A closed trade's realised P&L is
  policy-independent, which is arithmetic, not a limitation.
- **One trade per exit** was rejected: it fragments a scale-out and makes merge
  mandatory rather than corrective.

The second is the only shape where choosing FIFO or LIFO visibly changes a closed
trade's P&L, which is what most journals show. It also makes merge the normal way
to see a scale-out as one trade.

## Decisions to approve

1. **Matched lots** as described above — an exit closes a trade for the quantity it
   consumed and leaves the remainder open. Without it, the policy does not affect
   realised P&L.
2. **Derived, not stored** — imported trades are a projection; only manual trades
   and overrides persist.
3. **Two keys, not one** — trade ledger and execution ledger stay separate.
