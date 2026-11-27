import type { ChartInkSnapshot, ScanColumn, ScanColumnKind, ScanRow } from "./types";

export interface ChartInkScanDefinition {
  externalId: string;
  slug: string;
  name: string;
  query: string | null;
  scanRunToken: string | null;
  hideFilters: boolean;
  hideColumns: boolean;
  /** ChartInk's SQL select list for the scan's configured columns. */
  columnClause: string | null;
}

export interface ChartInkPage {
  csrfToken: string;
  scan: ChartInkScanDefinition;
}

export interface ChartInkUrl {
  url: string;
  slug: string;
}

const CHARTINK_HOSTS = new Set(["chartink.com", "www.chartink.com"]);
const IDENTITY_COLUMNS = new Set(["sr", "name", "nsecode", "bsecode", "group"]);
const CONDITIONAL_FILTER_SUFFIX = "-conditional-filters-color";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function stringValue(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/**
 * ChartInk embeds its scan payload in an HTML attribute. The payload uses
 * entities for every quote, and the nested atlas_json string is escaped twice;
 * decoding entities once produces valid JSON.
 */
export function decodeHtmlEntities(value: string): string {
  const named: Record<string, string> = {
    amp: "&",
    apos: "'",
    gt: ">",
    lt: "<",
    quot: '"',
  };

  return value.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, entity: string) => {
    if (entity.startsWith("#x") || entity.startsWith("#X")) {
      const code = Number.parseInt(entity.slice(2), 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    if (entity.startsWith("#")) {
      const code = Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    return named[entity.toLowerCase()] ?? match;
  });
}

export function parseChartInkScanUrl(input: string): ChartInkUrl {
  const raw = input.trim();
  if (!raw) throw new Error("Enter a ChartInk scan URL.");

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error("That is not a valid URL.");
  }

  if (!CHARTINK_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error("Use a chartink.com scan URL.");
  }

  const match = parsed.pathname.match(/^\/screener\/([^/]+)\/?$/);
  if (!match?.[1]) {
    throw new Error("Use a ChartInk scan URL in the form /screener/<name>.");
  }

  const slug = decodeURIComponent(match[1]).trim();
  if (!slug) throw new Error("The ChartInk scan URL is missing its slug.");

  return {
    url: `https://chartink.com/screener/${encodeURIComponent(slug)}`,
    slug,
  };
}

function csrfTokenFrom(html: string): string {
  const metaTags = html.match(/<meta\b[^>]*>/gi) ?? [];
  for (const tag of metaTags) {
    const name = /\bname=["']csrf-token["']/i.test(tag);
    if (!name) continue;

    const content = /\bcontent=["']([^"']+)["']/i.exec(tag);
    if (content?.[1]) return content[1];
  }

  return "";
}

const MEASURE_NAMES: Record<string, string> = {
  close: "Close",
  open: "Open",
  high: "High",
  low: "Low",
  volume: "Volume",
  vwap: "VWAP",
  turnover: "Turnover",
};

function measureExpression(value: string): string {
  if (value === "%_change") {
    return 'Daily "close - 1 candle ago close / 1 candle ago close * 100"';
  }
  const known = MEASURE_NAMES[value];
  if (known) return `Daily ${known}`;
  return `Daily ${value.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}`;
}

function fieldExpression(field: unknown, depth = 0): string | null {
  if (!isRecord(field) || depth > 8) return null;
  const measure = isRecord(field.measure) ? field.measure : null;
  const value = measure ? stringValue(measure.value) : "";
  if (!value) return null;

  // Function measurements need ChartInk's full indicator clause; skip rather
  // than send a malformed column clause.
  if (Array.isArray(field.parameters) && field.parameters.length > 0) return null;

  let expression = measureExpression(value);
  const operation = isRecord(field.operation) ? field.operation : null;
  if (operation) {
    const op = stringValue(operation.value);
    const right = isRecord(operation.field) ? fieldExpression(operation.field, depth + 1) : null;
    if (op && op !== "default" && right) expression = `${expression} ${op} ${right}`;
  }
  return expression;
}

/**
 * ChartInk's process response only contains the default columns unless the
 * request includes the scan's column select. The scan page exposes it as
 * `atlas_json.columns`.
 */
export function buildChartInkColumnClause(atlas: unknown): string | null {
  if (!isRecord(atlas) || !isRecord(atlas.columns)) return null;
  const children = Array.isArray(atlas.columns.children) ? atlas.columns.children : [];
  const parts: string[] = [];

  for (const column of children) {
    if (!isRecord(column) || column.isEnabled === false || !isRecord(column.field)) continue;
    const name = stringValue(column.name);
    const expression = fieldExpression(column.field);
    if (!name || !expression) continue;
    parts.push(`${expression} as '${name.replaceAll("'", "''")}'`);
  }

  return parts.length > 0 ? parts.join(", ") : null;
}

export function parseChartInkPage(html: string, expectedSlug?: string): ChartInkPage {
  const embedded = /:scan-json="([^"]*)"/s.exec(html);
  if (!embedded?.[1]) {
    throw new Error("This ChartInk page did not include a scan definition.");
  }

  let value: unknown;
  try {
    value = JSON.parse(decodeHtmlEntities(embedded[1]));
  } catch {
    throw new Error("Could not read the ChartInk scan definition.");
  }

  if (!isRecord(value)) throw new Error("The ChartInk scan definition was malformed.");

  const externalId = String(value.id ?? "").trim();
  const slug = stringValue(value.slug) || expectedSlug || "";
  const name = stringValue(value.name) || slug;
  const query = stringValue(value.atlas_query) || null;
  const scanRunToken = stringValue(value.scan_run_token) || null;

  if (!externalId) throw new Error("The ChartInk scan is missing its id.");
  if (!slug) throw new Error("The ChartInk scan is missing its slug.");
  if (expectedSlug && slug !== expectedSlug) {
    throw new Error("The ChartInk page did not match the requested scan.");
  }

  let columnClause: string | null = null;
  if (typeof value.atlas_json === "string") {
    try {
      columnClause = buildChartInkColumnClause(JSON.parse(value.atlas_json));
    } catch {
      // A malformed atlas_json must not prevent the scan clause from running.
    }
  }

  return {
    csrfToken: csrfTokenFrom(html),
    scan: {
      externalId,
      slug,
      name,
      query,
      scanRunToken,
      hideFilters: value.hide_filters === true,
      hideColumns: value.hide_columns === true,
      columnClause,
    },
  };
}

function columnLabel(key: string): string {
  const labels: Record<string, string> = {
    close: "Close",
    per_chg: "Chg%",
    volume: "Volume",
    open: "Open",
    high: "High",
    low: "Low",
    prev_close: "Prev close",
    turnover: "Turnover",
    market_cap: "Market cap",
    change: "Change",
    vwap: "VWAP",
  };
  if (labels[key]) return labels[key];

  return key
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
    .trim();
}

function columnKind(key: string, value: unknown): ScanColumnKind {
  if (key === "per_chg" || key.includes("percent") || key.includes("chg")) return "percent";
  if (key === "volume" || key.includes("volume")) return "volume";
  return typeof value === "number" ? "number" : "text";
}

function responseRows(value: Record<string, unknown>): unknown[] {
  if (value.scan_error) throw new Error(String(value.scan_error));
  if (value.under_maintenance) throw new Error(String(value.under_maintenance));
  if (!Array.isArray(value.data)) {
    throw new Error("ChartInk returned an unexpected scan response.");
  }
  return value.data;
}

function usableColumnKeys(rows: unknown[]): string[] {
  const first = rows.find(isRecord);
  if (!first) return [];

  return Object.keys(first).filter(
    (key) =>
      !IDENTITY_COLUMNS.has(key.toLowerCase()) &&
      !key.toLowerCase().endsWith(CONDITIONAL_FILTER_SUFFIX),
  );
}

function rowFrom(
  value: Record<string, unknown>,
  index: number,
  columnKeys: string[],
): ScanRow | null {
  const nseCode = stringValue(value.nsecode).toUpperCase();
  const bseCode = stringValue(value.bsecode);
  const tradingSymbol = nseCode || bseCode;
  if (!tradingSymbol) return null;

  const company = stringValue(value.name) || stringValue(value.company) || tradingSymbol;

  const values: Record<string, unknown> = {};
  for (const key of columnKeys) values[key] = value[key];

  const key = nseCode ? `nse:${nseCode}` : bseCode ? `bse:${bseCode}` : `row:${index}`;

  return {
    key,
    platform: nseCode ? { exchange: "NSE", tradingSymbol: nseCode } : null,
    tradingSymbol,
    company,
    values,
  };
}

export function parseChartInkResults(
  value: unknown,
  scan: Pick<ChartInkScanDefinition, "externalId" | "slug" | "name">,
  now = Date.now(),
): ChartInkSnapshot {
  if (!isRecord(value)) throw new Error("ChartInk returned an unexpected scan response.");

  const rows = responseRows(value);
  const columnKeys = usableColumnKeys(rows);
  const first = rows.find(isRecord);
  const columns: ScanColumn[] = columnKeys.map((key) => ({
    key,
    label: columnLabel(key),
    kind: columnKind(key, first?.[key]),
  }));

  const normalizedRows: ScanRow[] = [];
  rows.forEach((row, index) => {
    if (!isRecord(row)) return;
    const normalized = rowFrom(row, index, columnKeys);
    if (normalized) normalizedRows.push(normalized);
  });

  return {
    externalId: scan.externalId,
    slug: scan.slug,
    name: scan.name,
    columns,
    rows: normalizedRows,
    fetchedAt: now,
  };
}
