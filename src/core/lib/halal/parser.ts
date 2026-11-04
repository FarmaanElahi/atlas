export type ZamzamStatus = "COMPLIANT" | "NON_COMPLIANT" | "UNKNOWN";

export interface HalalListEntry {
  symbol: string;
  name: string;
}

export interface ZamzamStatusRecord {
  symbol: string;
  name: string | null;
  status: ZamzamStatus;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function decodeEntities(value: string): string {
  const named: Record<string, string> = {
    amp: "&",
    apos: "'",
    gt: ">",
    lt: "<",
    quot: '"',
    nbsp: " ",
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

function textContent(html: string): string {
  return decodeEntities(html.replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeHalalSymbol(value: string): string | null {
  const raw = value.trim();
  if (!raw) return null;

  const symbol = raw.split(":").at(-1)?.trim().toUpperCase() ?? "";
  return /^[A-Z0-9&.-]{1,30}$/.test(symbol) ? symbol : null;
}

/** Parse the public Zamzam Capital halal stock table. */
export function parseHalalStockList(html: string): HalalListEntry[] {
  const body = /<tbody\b[^>]*>([\s\S]*?)<\/tbody>/i.exec(html)?.[1] ?? html;
  const entries = new Map<string, HalalListEntry>();

  for (const row of body.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...(row[1] ?? "").matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map((cell) =>
      textContent(cell[1] ?? ""),
    );
    if (cells.length < 3) continue;

    const name = cells[1] ?? "";
    const symbol = normalizeHalalSymbol(cells[2] ?? "");
    if (!name || !symbol || entries.has(symbol)) continue;
    entries.set(symbol, { symbol, name });
  }

  return [...entries.values()];
}

/** Parse the public JSON feed used by screener.zamzam-capital.com. */
export function parseZamzamRowsResponse(value: unknown): ZamzamStatusRecord[] {
  if (!Array.isArray(value)) {
    throw new Error("The Zamzam screener returned an unexpected response.");
  }

  const records = new Map<string, ZamzamStatusRecord>();
  for (const item of value) {
    if (!isRecord(item)) continue;

    const symbol = typeof item.ticker === "string" ? normalizeHalalSymbol(item.ticker) : null;
    if (!symbol || records.has(symbol)) continue;

    const status =
      item.status === true ? "COMPLIANT" : item.status === false ? "NON_COMPLIANT" : "UNKNOWN";
    records.set(symbol, {
      symbol,
      name: typeof item.companyName === "string" ? item.companyName.trim() || null : null,
      status,
    });
  }

  return [...records.values()];
}
