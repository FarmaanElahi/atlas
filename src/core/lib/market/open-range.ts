export type OpenRangeLabel = "O=H" | "O=L" | "O=H=L" | null;

/** Prices are compared at paisa precision to ignore feed float noise. */
function paisa(value: number | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? Math.round(value * 100)
    : null;
}

export function openRangeLabel(
  open: number | undefined,
  high: number | undefined,
  low: number | undefined,
): OpenRangeLabel {
  const openPaisa = paisa(open);
  if (openPaisa === null) return null;

  const atHigh = paisa(high) === openPaisa;
  const atLow = paisa(low) === openPaisa;

  if (atHigh && atLow) return "O=H=L";
  if (atHigh) return "O=H";
  if (atLow) return "O=L";
  return null;
}

/** Parse a ChartInk cell value without treating blanks as zero. */
export function parsePrice(value: unknown): number | undefined {
  if (value === null || value === undefined || value === "") return undefined;
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) && number > 0 ? number : undefined;
}
