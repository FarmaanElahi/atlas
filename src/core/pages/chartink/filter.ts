import type { ScanRow } from "@atlas/core/lib/chartink/types";
import { normalizeHalalSymbol } from "@atlas/core/lib/halal/parser";
import type { HalalStockResult } from "@atlas/core/lib/halal/types";

/**
 * Filter ChartInk rows against the halal lookup.
 *
 * Off: every row. No NSE symbol: show, because it cannot be checked. Lookup in
 * flight: hide, because the answer is not known yet. Confirmed non-halal: hide.
 * Halal or unverified: show. Finished lookup without a result: show, so a
 * failed lookup does not silently remove every row.
 */
export function filterHalalRows(
  rows: readonly ScanRow[],
  statuses: Readonly<Record<string, HalalStockResult>>,
  pending: ReadonlySet<string>,
  showOnlyHalal: boolean,
): ScanRow[] {
  if (!showOnlyHalal) return [...rows];

  return rows.filter((row) => {
    const symbol = normalizeHalalSymbol(row.tradingSymbol);
    if (!symbol) return true;
    if (pending.has(symbol)) return false;

    const result = statuses[symbol];
    if (!result) return true;
    return result.status !== "non-halal";
  });
}
