import type {
  WatchlistColumnVisibility,
  WatchlistColumnWidths,
} from "@atlas/core/lib/watchlist/watchlist";

/**
 * Floors shared by the resizer and the grid template. If these change, the fit
 * calculation below changes with them.
 */
export const WATCHLIST_COLUMN_MIN_WIDTHS: WatchlistColumnWidths = {
  symbol: 80,
  last: 76,
  change: 58,
  changePercent: 52,
  turnover: 52,
};

/** `.atlas-watchlist__row` padding: 20px left, 6px right. */
const ROW_PADDING = 26;
/** `.atlas-watchlist__row` column gap. */
const COLUMN_GAP = 6;
/** Breathing room so a row is not fitted down to the last pixel. */
const COLUMN_COMFORT = 16;
const DATA_COLUMNS = ["last", "change", "changePercent", "turnover"] as const;

/** Drop from the least useful column when the width cannot hold them all. */
const DROP_ORDER: readonly (typeof DATA_COLUMNS)[number][] = [
  "turnover",
  "change",
  "changePercent",
  "last",
];

function neededWidth(columns: WatchlistColumnVisibility): number {
  let width = WATCHLIST_COLUMN_MIN_WIDTHS.symbol + ROW_PADDING;
  let count = 1;
  for (const key of DATA_COLUMNS) {
    if (!columns[key]) continue;
    width += WATCHLIST_COLUMN_MIN_WIDTHS[key];
    count += 1;
  }
  return width + COLUMN_GAP * (count - 1) + COLUMN_COMFORT;
}

/**
 * The saved choice, narrowed only when the row cannot hold the selected
 * columns at their readable minimums. A toggle must win whenever it fits,
 * instead of a fixed breakpoint hiding a column the user asked for.
 */
export function fitWatchlistColumns(
  columns: WatchlistColumnVisibility,
  width: number,
): WatchlistColumnVisibility {
  const next: WatchlistColumnVisibility = { ...columns };
  for (const key of DROP_ORDER) {
    if (neededWidth(next) <= width) break;
    next[key] = false;
  }
  return next;
}

/** Keep the same object when the fitted set did not change. */
export function sameWatchlistColumns(
  a: WatchlistColumnVisibility,
  b: WatchlistColumnVisibility,
): boolean {
  return (
    a.last === b.last &&
    a.change === b.change &&
    a.changePercent === b.changePercent &&
    a.turnover === b.turnover
  );
}
