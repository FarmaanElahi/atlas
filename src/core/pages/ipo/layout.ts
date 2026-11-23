import type { IpoColumnKey } from "@atlas/core/lib/ipo/columns";

/** Column tiers, because the host widget bar is often ~400px wide. */
export type IpoLayout = "full" | "compact" | "tiny";

const TIER_COLUMNS: Record<IpoLayout, readonly IpoColumnKey[]> = {
  full: ["listed", "last", "change", "sinceListing", "sinceIpo", "issue"],
  compact: ["listed", "last", "change", "sinceIpo"],
  tiny: ["last", "change"],
};

export function ipoLayoutForWidth(width: number): IpoLayout {
  if (width < 460) return "tiny";
  if (width < 560) return "compact";
  return "full";
}

/**
 * The columns the table renders: the saved choice, narrowed to what fits at
 * the current width. The Columns menu keeps showing the saved choice.
 */
export function visibleIpoColumns(
  layout: IpoLayout,
  columns: readonly IpoColumnKey[],
): IpoColumnKey[] {
  if (layout === "full") return [...columns];
  const allowed = TIER_COLUMNS[layout];
  return columns.filter((key) => allowed.includes(key));
}
