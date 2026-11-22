# Journal capital ledger and NAV performance

Status: **approved** — implemented; awaiting merge. This document is canonical
for the feature.

Related: [Journal API](../api/journal.md),
[Journal state](journal-state.md), [Backup API](../api/backup.md),
[Journal calculations](journal-calculations.md),
[Atlas architecture](../architecture.md).

## Why

The Journal currently reports trade P&L only. That is not a performance number:

- A deposit increases the account and makes raw P&L look larger.
- A withdrawal decreases the account and makes raw P&L look smaller.
- Charges paid from the account are not part of any trade, so they disappear.
- P&L from before the journal started has no place to live.
- A 10% gain on ₹1L and a 10% gain on ₹10L look identical in rupees but not in
  return.

The terminal already solves this with a capital ledger and NAV unitization. This
plan brings that system to Atlas, in the Journal widget, using the same
vocabulary the user already knows: starting balance, deposit, withdrawal,
charges, carried-forward P&L, NAV return, current equity, drawdown.

## Vocabulary

| Term                | Meaning                                                               |
| ------------------- | --------------------------------------------------------------------- |
| Capital ledger      | The journal's record of money in, money out, and capital expenses.    |
| Starting balance    | The first funding event. NAV starts at 100 on this event.             |
| Deposit             | External money added. Issues units at the current NAV.                |
| Withdrawal          | External money removed. Redeems units at the current NAV.             |
| Charges             | Brokerage, STT, platform fees, or other capital expenses.             |
| Carried-forward P&L | Signed P&L from before Atlas, entered once as history.                |
| Unit                | A share of the journal's equity. Units exist only in the calculation. |
| NAV                 | Net asset value of one unit. Starts at 100.                           |
| TWR                 | Time-weighted return: `end NAV / start NAV − 1`.                      |
| XIRR                | Money-weighted annual return from dated external cash flows.          |

## Data model

Stored in the existing ledger key, not a new key:

```text
atlas.journal.v2.ledger   (version 4)
  meta
  journals
  trades
  overrides
  capital: CapitalEntry[]   ← new
```

```ts
type CapitalEventType =
  "initial_balance" | "deposit" | "withdrawal" | "charges" | "carried_forward_pnl";

interface CapitalEntry {
  id: string;
  journalId: string;
  /** Journal account that received or paid the cash. */
  accountId: string;
  eventType: CapitalEventType;
  /** Positive for cash events; signed for carried_forward_pnl. */
  amount: number;
  at: number;
  notes: string;
  createdAt: number;
}
```

The account is required for new entries and must belong to the active journal.
It is provenance, not a filter: NAV and all metrics stay unified across accounts.
A legacy entry with an empty account id is displayed as **Unassigned** and is
never silently reassigned.

Why the same key:

- One atomic write for the whole journal, as today.
- Backup, local export, and restore already copy this key.
- No migration of old data: a missing `capital` array parses as `[]`.
- A capital entry edit rewrites one small array, not the execution ledger.

Accounts live in the execution ledger, scoped by journal. See
[Journal state](journal-state.md) for the account model and migration.

### Event semantics

| Event                 | Capital effect      | Units effect           | NAV effect        |
| --------------------- | ------------------- | ---------------------- | ----------------- |
| `initial_balance`     | `capital = amount`  | `units = amount / 100` | set to 100        |
| `deposit`             | `+ amount`          | `+ amount / NAV`       | unchanged         |
| `withdrawal`          | `− amount` (capped) | `− amount / NAV`       | unchanged         |
| `charges`             | `− amount`          | unchanged              | `capital / units` |
| `carried_forward_pnl` | `+ signed amount`   | unchanged              | `capital / units` |
| closed trade          | `+ netPnl`          | unchanged              | `capital / units` |

The two rules that make this correct:

1. **Cash flows move units, not NAV.** A deposit or withdrawal at the current
   NAV must leave the return unchanged.
2. **Performance and expenses move NAV, not units.** Charges, carried-forward
   P&L, and closed-trade P&L change equity without changing the unit count.

If a loss takes equity to zero, there is no unit value left. A later deposit
starts a new unit base at NAV 100; the old return history is not resurrected.

### Return and drawdown

```text
NAV           = capital / units
TWR return    = (end NAV / start NAV − 1) × 100
drawdown      = (peak NAV − NAV) / peak NAV × 100
max drawdown  = max drawdown across all snapshots
```

Drawdown is measured on **NAV**, not raw capital. A deposit raises capital and
would otherwise hide a real drawdown.

### Money-weighted return (XIRR)

NAV return is time-weighted: it ignores when money arrived. XIRR is the
money-weighted companion, so the Journal shows both.

Cash flows use the investor's point of view:

| Event                                   | XIRR cash flow |
| --------------------------------------- | -------------- |
| `initial_balance`                       | negative       |
| `deposit`                               | negative       |
| `withdrawal`                            | positive       |
| `charges`                               | none           |
| `carried_forward_pnl`                   | none           |
| Closing equity at the end of the period | positive       |

Charges and carried-forward P&L are performance, not external flows. Including
them would treat a loss as new money.

```text
NPV(r) = Σ CF_i / (1 + r) ^ ((t_i − t_0) / 365 days)
XIRR   = the r where NPV(r) = 0
```

- All time: flows start at the first funding entry; closing equity is today's
  current equity.
- A period that starts after funding also gets a negative **starting equity**
  flow at the period boundary, so pre-period capital is not mistaken for a new
  deposit.
- XIRR is `null` when there is no positive and negative flow, when every flow
  shares one date, or when the ledger spans less than 30 days. Annualising a few
  days of flows produces meaningless numbers.
- The solver uses Newton–Raphson and falls back to bisection. A result below
  −99.99% is clamped, not returned as infinity.

### Periods

The Journal period selector (`1W`, `1M`, `3M`, `6M`, `1Y`, `YTD`, `All`) drives
the performance strip. A collapsed range control on the right opens From/To
IST date-time inputs and marks itself **Custom** once a range is applied.

- Period return uses the last NAV snapshot at or before the period start, and
  the last snapshot at or before the period end. A preset ends at now; a custom
  range ends at its To date-time.
- Custom values are inclusive IST date-times. A date-only To value means 23:59.
  The table and the performance strip use the same range.
- Period starting capital is the equity at that start snapshot.
- Period gross P&L is closed-trade gross P&L plus carried-forward P&L entries in
  the period.
- Period charges are trade fees plus capital charges in the period.
- Period net P&L is gross minus charges.
- Trade fees are already included in each trade's `netPnl`; the summary reports
  them separately but never subtracts them twice.
- `allTime` is always measured to today, even when the custom period ends in the
  past.

### Trades and funding

- A trade that closes before the first funding entry is ignored by the NAV
  engine. It belongs to history the capital ledger does not cover. A trader who
  wants that history records `carried_forward_pnl` or backdates the starting
  balance.
- A trade that opens before funding but closes after it counts at close, with no
  allocation at entry.
- Only **fully closed trades** move NAV. Unrealised P&L on open positions stays
  in the existing **Unrealised** metric and is not invented into historical
  snapshots.

### Per-trade metrics

For every trade opened after funding:

```text
capitalAtEntry    = equity just before the trade opened
peakPositionValue = peak cost basis of the position while scaling in and out
allocationPct     = peakPositionValue / capitalAtEntry × 100
rocPct            = netPnl / capitalAtEntry × 100
```

Peak position value is the maximum committed cost basis, not the sum of every
buy. Scaling in and out must not inflate allocation.

## API

`window.atlasJournal` gains four calls. They run in the page realm; no bridge,
no worker hop.

```ts
interface JournalApi {
  listCapital(): Promise<CapitalEntry[]>;
  addCapital(input: CapitalInput): Promise<CapitalEntry>;
  deleteCapital(id: string): Promise<void>;
  performance(input?: { since?: number | null; now?: number }): Promise<CapitalSummary>;
}
```

`performance` always uses the full active journal, not the table filter. The
table may be filtered; the denominator must not be.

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
    /** Annual money-weighted return. Null when the flows cannot solve. */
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
    /** Annual money-weighted return for the period. */
    xirrPct: number | null;
  };
  tradeMetrics: Record<
    string,
    { capitalAtEntry: number; peakPositionValue: number; allocationPct: number; rocPct: number }
  >;
}
```

## UI

### Journal header and strip

- A wallet button in the header, plus **Capital ledger** in the overflow menu.
- A performance strip in the terminal metric format:
  - **Gross P&L (Trades)** — trade gross plus carried-forward P&L, with gross
    return over starting capital and the CF amount.
  - **Net P&L (Post-Fees)** — gross minus fees and capital charges, with the NAV
    time-weighted return and the charge amount.
  - **Total Portfolio Capital** — current journal equity, unified across
    accounts.
  - **Win Rate** — winning ÷ closed trades, with the count.
  - **Max Drawdown** — period peak-to-trough NAV drawdown, with open positions.
- A line below the cards shows NAV, XIRR, and unrealised P&L.
- With no capital entries the strip shows **Set capital**, not zeroes or fake
  percentages.

### Capital dialog

Title: **Capital Ledger & Portfolio Sizing**. Subtitle explains NAV.

Five cards, matching the terminal:

1. Starting capital
2. Net inflows
3. Carried-forward P&L (signed)
4. Total charges
5. Current equity

A NAV line below the cards: current NAV, all-time TWR return, all-time XIRR,
and max drawdown.

Form:

- Event type: starting balance only when the ledger is empty, then deposit,
  withdrawal, charges, carried-forward P&L.
- Amount; signed for carried-forward P&L.
- Date.
- Account: required. The picker is the same journal account list used by the
  Executions tab and the import dialog. There is no "all accounts / unspecified"
  option.
- Notes.
- Add entry.

With no accounts, the dialog does not show the form. It explains that an account
is required and offers **Add account**, which closes the ledger and opens the
account form.

History:

- Date, type badge, account, amount, notes, delete with a second-click
  confirmation.
- Newest last, matching how the ledger is read.
- A legacy row with no account shows **Unassigned**, never a selectable choice.

### Trade table

- Optional **Alloc %** and **ROC %** columns in the full layout.
- They are display-only; they cannot be sorted yet because sorting lives in the
  trade query, not the performance engine.
- The expanded row shows **Capital at entry**, **Peak allocation**, and **ROC**.

## Validation

| Rule                                                  | Behavior                              |
| ----------------------------------------------------- | ------------------------------------- |
| Every capital entry names an account                  | Required; no unspecified option       |
| Account must belong to the active journal             | Rejected                              |
| Only one `initial_balance` per journal                | Rejected; delete the first to replace |
| `initial_balance` must be the first event             | Rejected                              |
| Any later event before the starting balance           | Rejected                              |
| Deposit, withdrawal, charge ≤ 0                       | Rejected                              |
| Carried-forward P&L = 0                               | Rejected                              |
| Withdrawal larger than current equity                 | Rejected in the dialog                |
| Charge larger than current equity                     | Rejected in the dialog                |
| Delete the starting balance while other entries exist | Allowed; next event becomes funding   |

## Storage, backup, and export

- Ledger version becomes 4; old records parse with `capital: []`.
- Execution ledger version 3 adds `journalId` and `label` to accounts. Legacy
  accounts are adopted by the active journal on first read.
- `atlas.journal.v2.ledger` and `atlas.journal.v2.executions` are already in the
  backup allowlist and local export, so no allowlist change is needed.
- Restoring an old bundle leaves capital empty and adopts its accounts into the
  active journal. Restoring a new bundle restores accounts, capital, and their
  journal links exactly.
- The Journal page listens for `atlas:backup:restored` today; it reloads accounts
  and capital performance through the same path.

## Tests

Unit tests for the engine:

1. Initial balance sets NAV 100.
2. Deposit at NAV 110 leaves the return at +10%.
3. Withdrawal at NAV 120 leaves the return at +20% and reduces equity.
4. Charges lower NAV by the charged amount.
5. Carried-forward loss and profit change NAV but not units.
6. Period return starts from the NAV at the period boundary.
7. Drawdown is measured on NAV, not capital.
8. Peak allocation ignores repeated scaling in and out.
9. A trade before funding does not enter NAV.
10. Old ledger records parse with no capital entries.
11. XIRR returns the annual rate for a one-year 10% gain.
12. XIRR handles a mid-period deposit without treating it as return.
13. XIRR returns `null` when there is no sign change or only one date.
14. XIRR returns `null` before the ledger spans 30 days.
15. A capital entry without an account from this journal is rejected.
16. An account with capital history is not removed.
17. A fixture asserts every `CapitalTotals`, `CapitalPeriod`, and
    `TradePerformance` field together, including gross/net/charges/CF, NAV,
    TWR, XIRR, drawdown, win counts, allocation, and ROC.
18. A fixture asserts every `TradeSummary` field: quantities, averages, times,
    gross/fees/net, return, R, status, unrealised, and totals.

Store tests:

- Starting balance first, deposit second.
- Second starting balance rejected.
- Backdated event before the starting balance rejected.
- Zero and negative invalid amounts rejected.

## Delivery

One feature PR: this document, edits to `docs/api/journal.md` and
`docs/architecture/journal-state.md`, the capital model and ledger storage, the
NAV/XIRR/drawdown engine, the API, the performance strip, the capital dialog,
allocation/ROC display, and tests. The visual check uses a 360px harness and the
live Dhan widget in Chrome CDP.

## Open decisions

All four decisions are resolved:

1. **Open positions in NAV.** NAV stays realised-only; unrealised remains a
   separate metric. Historical NAV never invents marks.
2. **Account scope.** Accounts belong to the journal. Every capital entry names
   one, but NAV and all metrics remain journal-wide. Per-account analytics are
   deliberately not built.
3. **XIRR.** Included as the money-weighted companion to TWR.
4. **Allocation/ROC.** Optional full-layout columns plus expanded-row details;
   display-only for now.

## Acceptance criteria

- A deposit and a withdrawal at the current NAV do not change the reported
  return.
- XIRR matches the annual rate of a simple one-year gain and remains defined
  around mid-period deposits.
- Two journals have independent capital ledgers.
- The capital dialog records, displays, and deletes every event type.
- The performance strip follows the period selector.
- Backup and restore round-trip capital entries.
- Typecheck, lint, format, tests, and a real Chrome visual check pass.
