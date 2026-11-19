import type { Trade, TradeTotals } from "./types";

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/**
 * Totals follow the query filter, not the page. Open trades count toward
 * `count` and their realised portion counts toward `netPnl`; win rate and
 * averages cover closed trades only.
 */
export function summarizeTrades(trades: readonly Trade[]): TradeTotals {
  let netPnl = 0;
  let closed = 0;
  let wins = 0;
  let losses = 0;
  let winTotal = 0;
  let lossTotal = 0;

  for (const trade of trades) {
    netPnl += trade.netPnl;

    if (trade.status === "open") continue;
    closed += 1;

    if (trade.status === "win") {
      wins += 1;
      winTotal += trade.netPnl;
    } else if (trade.status === "loss") {
      losses += 1;
      lossTotal += trade.netPnl;
    }
  }

  return {
    netPnl: round(netPnl, 2),
    count: trades.length,
    winRate: closed > 0 ? round((wins / closed) * 100, 2) : 0,
    avgWin: wins > 0 ? round(winTotal / wins, 2) : 0,
    avgLoss: losses > 0 ? round(lossTotal / losses, 2) : 0,
  };
}
