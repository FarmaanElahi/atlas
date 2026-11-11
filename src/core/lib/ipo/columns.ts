export const IPO_COLUMNS = [
  { key: "listed", label: "Listed" },
  { key: "last", label: "Last" },
  { key: "change", label: "Chg%" },
  { key: "sinceListing", label: "Since Listing" },
  { key: "sinceIpo", label: "Since IPO" },
  { key: "issue", label: "Issue" },
] as const;

export type IpoColumnKey = (typeof IPO_COLUMNS)[number]["key"];

export function isIpoColumnKey(value: unknown): value is IpoColumnKey {
  return typeof value === "string" && IPO_COLUMNS.some((column) => column.key === value);
}

export const IPO_COLUMN_DEFAULT_WIDTHS: Record<IpoColumnKey, number> = {
  listed: 52,
  last: 62,
  change: 52,
  sinceListing: 66,
  sinceIpo: 62,
  issue: 52,
};

export const IPO_COLUMN_MIN_WIDTH = 40;
