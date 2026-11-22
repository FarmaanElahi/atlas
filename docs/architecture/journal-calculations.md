# Journal calculation audit

Status: **canonical** — every displayed money or return calculation maps to a
pure function and a unit test.

Related: [Journal API](../api/journal.md),
[Journal state](journal-state.md),
[Journal capital ledger](journal-capital.md).

## Metric format

The Trades strip uses the terminal card format:

| Card                    | Calculation                                  | Percentage badge         |
| ----------------------- | -------------------------------------------- | ------------------------ |
| Gross P&L (Trades)      | closed-trade gross P&L + carried-forward P&L | gross ÷ starting capital |
| Net P&L (Post-Fees)     | gross P&L − trade fees − capital charges     | NAV time-weighted return |
| Total Portfolio Capital | current equity after every capital event     | none                     |
| Win Rate                | winning closed trades ÷ closed trades        | none                     |
| Max Drawdown            | peak-to-trough NAV drawdown in the period    | none                     |

Below the cards: NAV, XIRR, and unrealised P&L.

Trade rows show **—** for Net P&L and Return while a trade has no exits. Entry
fees are prorated to the closed quantity, so an open position does not show a
negative fee-only P&L.

## Calculation map

### Trade summary — `src/core/lib/journal/trade.ts`

| Field            | Definition                                                | Test                                    |
| ---------------- | --------------------------------------------------------- | --------------------------------------- |
| `entryQuantity`  | Σ entry quantity                                          | `calculations.test.ts`                  |
| `exitQuantity`   | Σ exit quantity                                           | `calculations.test.ts`                  |
| `openQuantity`   | max(0, entry − exit)                                      | `calculations.test.ts`                  |
| `avgEntryPrice`  | quantity-weighted entry price                             | `calculations.test.ts`                  |
| `avgExitPrice`   | quantity-weighted exit price, null without exits          | `calculations.test.ts`                  |
| `openedAt`       | earliest fill                                             | `calculations.test.ts`                  |
| `closedAt`       | latest fill when flat, null while open                    | `calculations.test.ts`                  |
| `durationMs`     | closedAt − openedAt, null while open                      | `calculations.test.ts`                  |
| `grossPnl`       | (exit value − consumed entry value) × direction sign      | `calculations.test.ts`                  |
| `fees`           | entry fees × closed/entry + exit fees                     | `calculations.test.ts`                  |
| `netPnl`         | grossPnl − fees                                           | `calculations.test.ts`                  |
| `returnPct`      | netPnl ÷ consumed entry value × 100                       | `calculations.test.ts`                  |
| `rMultiple`      | netPnl ÷ \|(entry − stop) × closed quantity\|             | `calculations.test.ts`, `trade.test.ts` |
| `status`         | open, or win/loss/breakeven from realised net P&L         | `calculations.test.ts`                  |
| `unrealizedPnl`  | open quantity marked at the supplied price                | `calculations.test.ts`                  |
| `lastPrice`      | supplied mark                                             | `calculations.test.ts`                  |
| `markToMarket()` | open-quantity P&L at one price; null when flat or invalid | `calculations.test.ts`                  |

### Totals — `totalsOf` / `summarizeTrades`

| Field           | Definition                                  | Test                   |
| --------------- | ------------------------------------------- | ---------------------- |
| `netPnl`        | Σ realised net P&L, including partial exits | `calculations.test.ts` |
| `unrealizedPnl` | Σ known open marks                          | `calculations.test.ts` |
| `count`         | every trade in the filter                   | `calculations.test.ts` |
| `winRate`       | wins ÷ closed trades                        | `calculations.test.ts` |
| `avgWin`        | mean net P&L of wins                        | `calculations.test.ts` |
| `avgLoss`       | mean net P&L of losses                      | `calculations.test.ts` |
| `totalR`        | Σ R multiples that exist                    | `calculations.test.ts` |

### Capital and NAV — `src/core/lib/journal/performance.ts`

| Field                            | Definition                                              | Test                                          |
| -------------------------------- | ------------------------------------------------------- | --------------------------------------------- |
| `startingCapital`                | first funding event                                     | `calculations.test.ts`                        |
| `currentCapital`                 | equity after cash flows, charges, CF P&L, closed trades | `calculations.test.ts`                        |
| `nav`                            | capital ÷ units, starting at 100                        | `calculations.test.ts`                        |
| `returnPct`                      | current NAV ÷ 100 − 1                                   | `calculations.test.ts`                        |
| `totalDeposits`                  | Σ deposits                                              | `calculations.test.ts`                        |
| `totalWithdrawals`               | Σ redeemed withdrawals                                  | `calculations.test.ts`                        |
| `netInflows`                     | deposits − withdrawals                                  | `calculations.test.ts`                        |
| `grossPnl`                       | closed-trade gross + carried-forward P&L                | `calculations.test.ts`                        |
| `tradeFees`                      | Σ realised fees on closed trades                        | `calculations.test.ts`                        |
| `capitalCharges`                 | Σ charge events                                         | `calculations.test.ts`                        |
| `totalCharges`                   | trade fees + capital charges                            | `calculations.test.ts`                        |
| `carriedForwardPnl`              | signed prior P&L                                        | `calculations.test.ts`                        |
| `netPnl`                         | grossPnl − totalCharges                                 | `calculations.test.ts`                        |
| `peakNav`                        | highest NAV snapshot                                    | `calculations.test.ts`                        |
| `maxDrawdownPct`                 | largest peak-to-trough NAV drawdown                     | `calculations.test.ts`                        |
| `currentDrawdownPct`             | drawdown from peak NAV today                            | `calculations.test.ts`                        |
| `xirrPct`                        | annual money-weighted return from dated external flows  | `calculations.test.ts`, `performance.test.ts` |
| `period.startingCapital`         | equity at the period boundary                           | `calculations.test.ts`                        |
| `period.endingCapital`           | equity at the period end                                | `calculations.test.ts`                        |
| `period.startingNav`             | NAV at the period boundary                              | `calculations.test.ts`                        |
| `period.endingNav`               | NAV at the period end                                   | `calculations.test.ts`                        |
| `period.returnPct`               | period NAV return                                       | `calculations.test.ts`                        |
| `period.grossReturnPct`          | period gross ÷ period starting capital                  | `calculations.test.ts`                        |
| `period.netInflows`              | period deposits − withdrawals                           | `calculations.test.ts`                        |
| `period.grossPnl`                | period closed-trade gross + period CF P&L               | `calculations.test.ts`                        |
| `period.carriedForwardPnl`       | period CF P&L                                           | `calculations.test.ts`                        |
| `period.charges`                 | period trade fees + period capital charges              | `calculations.test.ts`                        |
| `period.netPnl`                  | period gross − period charges                           | `calculations.test.ts`                        |
| `period.drawdownPct`             | period peak-to-trough NAV drawdown                      | `calculations.test.ts`                        |
| `period.closedTrades`            | closed trades in the period                             | `calculations.test.ts`                        |
| `period.winningTrades`           | winners in the period                                   | `calculations.test.ts`                        |
| `period.losingTrades`            | losers in the period                                    | `calculations.test.ts`                        |
| `period.winRate`                 | winners ÷ closed trades                                 | `calculations.test.ts`                        |
| `period.xirrPct`                 | period XIRR                                             | `calculations.test.ts`                        |
| `tradeMetrics.capitalAtEntry`    | equity before the trade opened                          | `calculations.test.ts`                        |
| `tradeMetrics.peakPositionValue` | peak committed cost basis while scaling                 | `calculations.test.ts`                        |
| `tradeMetrics.allocationPct`     | peak position ÷ capital at entry × 100                  | `calculations.test.ts`                        |
| `tradeMetrics.rocPct`            | realised net P&L ÷ capital at entry × 100               | `calculations.test.ts`                        |

NAV unitization:

```text
initial:    capital = amount; units = amount / 100; NAV = 100
deposit:    capital += amount; units += amount / NAV
withdrawal: capital −= amount; units −= amount / NAV
charges:    capital −= amount; NAV = capital / units
CF P&L:     capital += signed amount; NAV = capital / units
trade close:capital += netPnl; NAV = capital / units
```

A deposit or withdrawal at the current NAV leaves the return unchanged. A
charge lowers NAV. A total loss resets to NAV 0; a later deposit starts a new
unit base at 100.

`calculations.test.ts` also asserts that a later deposit changes only current
capital, total deposits, net inflows, and units. NAV, TWR, gross/net P&L,
charges, peak/current drawdown, win counts, and trade metrics for trades opened
before the deposit stay identical.

### Period windows — `src/core/pages/journal/settings.ts`

| Window   | Start                            | Test               |
| -------- | -------------------------------- | ------------------ |
| `1w`     | now − 7 days                     | `settings.test.ts` |
| `1m`     | now − 30 days                    | `settings.test.ts` |
| `3m`     | now − 90 days                    | `settings.test.ts` |
| `6m`     | now − 180 days                   | `settings.test.ts` |
| `1y`     | now − 365 days                   | `settings.test.ts` |
| `ytd`    | January 1 UTC                    | `settings.test.ts` |
| `all`    | no start                         | `settings.test.ts` |
| `custom` | inclusive IST From/To date-times | `settings.test.ts` |

`isTradeInRange` assigns a closed trade to the range it closed in and an open
trade to the range it opened in; tested in `calculations.test.ts`. A custom
range ends at its To date-time; a date-only To means 23:59 IST. The performance
engine's `until` caps the period, while `allTime` still runs to today.

### Display formatting — `src/core/pages/journal/format.ts`

Money, signed money, price, percent, duration, timestamp, clock, tone, and the
IST `datetime-local` round trip are covered by `format.test.ts`.

### Consolidated order legs — `orderLegs`

| Field      | Definition                                                                | Test                   |
| ---------- | ------------------------------------------------------------------------- | ---------------------- |
| `key`      | fill id, with a `-open` suffix removed so a sign-flip order stays one leg | `calculations.test.ts` |
| `orderId`  | broker order id for imported fills; null for manual fills                 | `calculations.test.ts` |
| `side`     | fill side                                                                 | `calculations.test.ts` |
| `quantity` | Σ fill quantity in the order                                              | `calculations.test.ts` |
| `value`    | Σ quantity × price                                                        | `calculations.test.ts` |
| `fills`    | number of fills in the order                                              | `calculations.test.ts` |
| `at`       | earliest fill time                                                        | `calculations.test.ts` |
| `fillIds`  | the fills the leg represents                                              | `calculations.test.ts` |

The expanded trade row renders one leg per order id. The full layout uses the
terminal columns: Leg #, Side, Order ID, Quantity, Avg Price, Total Value, Fills,
Execution Time. Compact layouts use two-line cards with the same values. Clicking
a leg marks every fill in that order on the chart.

## Scenario tests

`performance.test.ts` adds:

- deposit at higher NAV leaves return unchanged;
- withdrawal redeems units and leaves return unchanged;
- charges lower NAV;
- carried-forward loss/profit changes NAV without units;
- period return starts from the boundary NAV;
- NAV drawdown, not raw-capital drawdown;
- peak allocation ignores repeated scaling;
- a trade before funding never enters NAV;
- XIRR for a one-year 10% gain, mid-period deposit, no sign change, one date,
  and under 30 days;
- over-withdrawal is capped at available equity;
- period XIRR starts from equity already invested at the boundary.

## Persistence and account tests

- `store.test.ts` — journal-scoped accounts, duplicate reuse, cross-journal ids,
  legacy adoption, import account requirement, broker match, dedupe, deletion.
- `journal.test.ts` — active-journal accounts, cross-journal trade/execution
  isolation, capital account ownership, deletion blocked by capital history.
- `storage-executions.test.ts` — legacy account adoption and persistence.
- `storage-persistence.test.ts` — capital round-trip and legacy empty account.
- `ledger.test.ts` — capital validation (single starting balance, ordering,
  amounts, account required).

## Not a calculation test

Host quotes, chart pixels, and broker login are not financial calculations. The
open-position mark formula is tested in `markToMarket`; the quote source itself
is checked in the Chrome visual pass.
