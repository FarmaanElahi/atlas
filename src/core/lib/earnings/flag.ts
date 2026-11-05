import { dateKeyParts, istTodayKey } from "./calendar";

/** Show the earnings flag when results are within this many trading sessions. */
export const EARNINGS_FLAG_TRADING_SESSIONS = 7;

const DAY_MS = 86_400_000;

/** Number of weekdays strictly after `fromDateKey` through `toDateKey`. */
export function tradingSessionsUntil(fromDateKey: string, toDateKey: string): number | null {
  const from = dateKeyParts(fromDateKey);
  const to = dateKeyParts(toDateKey);
  if (!from || !to) return null;

  const start = Date.UTC(from.year, from.month - 1, from.day);
  const end = Date.UTC(to.year, to.month - 1, to.day);
  if (end < start) return null;

  let sessions = 0;
  for (let timestamp = start + DAY_MS; timestamp <= end; timestamp += DAY_MS) {
    const weekday = new Date(timestamp).getUTCDay();
    if (weekday !== 0 && weekday !== 6) sessions += 1;
  }
  return sessions;
}

/** True when an earnings date is today or within the configured trading sessions. */
export function isEarningsWithinTradingSessions(
  dateKey: string,
  todayKey = istTodayKey(),
  sessions = EARNINGS_FLAG_TRADING_SESSIONS,
): boolean {
  const distance = tradingSessionsUntil(todayKey, dateKey);
  return distance !== null && distance >= 0 && distance <= sessions;
}
