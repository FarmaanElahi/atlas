import type { OrderSide, ParseError, ParseResult, ParsedExecution, ProductBucket } from "../types";

/** Equity series suffixes that some Console exports append to the symbol. */
const SERIES_SUFFIXES = ["-EQ", "-BE", "-SM", "-ST", "-BZ"];

const REQUIRED_COLUMNS = ["symbol", "trade_date", "trade_type", "quantity", "price"];

function pad(value: string): string {
  return value.length === 1 ? `0${value}` : value;
}

function normalizeDateToken(token: string): string | null {
  const yearFirst = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(token);
  if (yearFirst) {
    const [, year, month, day] = yearFirst;
    if (year && month && day) return `${year}-${pad(month)}-${pad(day)}`;
  }

  const dayFirst = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(token);
  if (dayFirst) {
    const [, day, month, year] = dayFirst;
    if (day && month && year) return `${year}-${pad(month)}-${pad(day)}`;
  }

  return null;
}

/**
 * Console exports timestamps in IST with either a year-first or a day-first
 * date. The time may live in its own column or be appended to the date.
 */
function parseIstInstant(datePart: string, timePart: string): number | null {
  const [head, ...rest] = datePart.trim().split(/[ T]/);
  if (!head) return null;

  const dateToken = normalizeDateToken(head);
  const timeText = rest.length > 0 ? rest.join(" ") : timePart;

  if (!dateToken) {
    // The date sometimes arrives inside the time column instead.
    const [nestedHead, ...nestedRest] = timeText.trim().split(/[ T]/);
    const nestedDate = nestedHead ? normalizeDateToken(nestedHead) : null;
    if (!nestedDate) return null;
    return toEpoch(nestedDate, nestedRest.join(" "));
  }

  return toEpoch(dateToken, timeText);
}

function toEpoch(date: string, timeText: string): number | null {
  const match = /(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(timeText);
  let time = "00:00:00";

  if (match) {
    const [, hours, minutes, seconds] = match;
    if (hours && minutes) time = `${pad(hours)}:${minutes}:${seconds ?? "00"}`;
  }

  const value = Date.parse(`${date}T${time}+05:30`);
  return Number.isNaN(value) ? null : value;
}

function stripSeriesSuffix(symbol: string): string {
  let value = symbol.trim().toUpperCase();
  for (const suffix of SERIES_SUFFIXES) {
    if (value.endsWith(suffix)) {
      value = value.slice(0, -suffix.length);
      break;
    }
  }
  return value;
}

function productFrom(value: string): ProductBucket {
  const normalized = value.trim().toUpperCase();
  if (normalized === "MIS" || normalized === "INTRADAY") return "intraday";
  if (normalized === "CNC" || normalized === "NRML" || normalized === "DELIVERY") return "delivery";
  return "unknown";
}

function sideFrom(value: string): OrderSide | null {
  const normalized = value.trim().toLowerCase();
  if (normalized === "buy" || normalized === "b") return "buy";
  if (normalized === "sell" || normalized === "s") return "sell";
  return null;
}

function numberFrom(value: string): number | null {
  const cleaned = value.trim().replace(/,/g, "");
  if (cleaned === "") return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Minimal RFC 4180 reader. Console exports quote fields that contain commas,
 * and some versions emit a byte-order mark.
 */
export function parseCsv(text: string): string[][] {
  const input = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let index = 0;

  while (index < input.length) {
    const char = input[index];

    if (quoted) {
      if (char === '"') {
        if (input[index + 1] === '"') {
          field += '"';
          index += 2;
          continue;
        }
        quoted = false;
        index += 1;
        continue;
      }
      field += char;
      index += 1;
      continue;
    }

    if (char === '"') {
      quoted = true;
      index += 1;
      continue;
    }

    if (char === ",") {
      row.push(field);
      field = "";
      index += 1;
      continue;
    }

    if (char === "\r") {
      index += 1;
      continue;
    }

    if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      index += 1;
      continue;
    }

    field += char;
    index += 1;
  }

  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((cells) => cells.some((cell) => cell.trim() !== ""));
}

interface ColumnMap {
  symbol: number;
  isin: number;
  tradeDate: number;
  exchange: number;
  segment: number;
  series: number;
  tradeType: number;
  quantity: number;
  price: number;
  tradeId: number;
  orderId: number;
  executionTime: number;
  product: number;
}

function readColumns(header: readonly string[]): ColumnMap {
  const index = (name: string) => header.indexOf(name);
  return {
    symbol: index("symbol"),
    isin: index("isin"),
    tradeDate: index("trade_date"),
    exchange: index("exchange"),
    segment: index("segment"),
    series: index("series"),
    tradeType: index("trade_type"),
    quantity: index("quantity"),
    price: index("price"),
    tradeId: index("trade_id"),
    orderId: index("order_id"),
    executionTime: index("order_execution_time"),
    product: index("product"),
  };
}

function cell(row: readonly string[], column: number): string {
  if (column < 0) return "";
  return (row[column] ?? "").trim();
}

/**
 * Parses a Zerodha Console tradebook. Every failure is per row: a malformed row
 * is skipped and reported, and the rest of the file still imports.
 */
export function parseZerodhaTradebook(content: string): ParseResult {
  const rows = parseCsv(content);

  if (rows.length === 0) {
    return { executions: [], errors: [{ row: 0, reason: "The file is empty" }], totalRows: 0 };
  }

  const header = (rows[0] ?? []).map((value) => value.trim().toLowerCase());
  const missing = REQUIRED_COLUMNS.filter((name) => header.indexOf(name) === -1);
  const totalRows = Math.max(0, rows.length - 1);

  if (missing.length > 0) {
    return {
      executions: [],
      errors: [{ row: 0, reason: `Missing columns: ${missing.join(", ")}` }],
      totalRows,
    };
  }

  const columns = readColumns(header);
  const executions: ParsedExecution[] = [];
  const errors: ParseError[] = [];

  for (let offset = 1; offset < rows.length; offset += 1) {
    const row = rows[offset];
    if (!row) continue;

    const rowNumber = offset;
    const fail = (reason: string) => errors.push({ row: rowNumber, reason });

    const symbol = stripSeriesSuffix(cell(row, columns.symbol));
    if (!symbol) {
      fail("Missing symbol");
      continue;
    }

    const executedAt = parseIstInstant(
      cell(row, columns.tradeDate),
      cell(row, columns.executionTime),
    );
    if (executedAt === null) {
      fail("Unreadable execution time");
      continue;
    }

    const side = sideFrom(cell(row, columns.tradeType));
    if (!side) {
      fail("Unreadable trade type");
      continue;
    }

    const quantity = numberFrom(cell(row, columns.quantity));
    if (quantity === null || quantity <= 0) {
      fail("Unreadable quantity");
      continue;
    }

    const price = numberFrom(cell(row, columns.price));
    if (price === null || price < 0) {
      fail("Unreadable price");
      continue;
    }

    const exchange = (cell(row, columns.exchange) || "NSE").toUpperCase();
    const orderId = cell(row, columns.orderId);
    const rawTradeId = cell(row, columns.tradeId);
    const brokerTradeId =
      rawTradeId !== ""
        ? rawTradeId
        : `${symbol}-${executedAt}-${orderId || "0"}-${quantity}-${price}`;

    executions.push({
      broker: "zerodha",
      brokerTradeId,
      orderId,
      symbol: { exchange, tradingSymbol: symbol },
      side,
      quantity,
      price,
      fee: 0,
      product: columns.product >= 0 ? productFrom(cell(row, columns.product)) : "unknown",
      executedAt,
    });
  }

  return { executions, errors, totalRows };
}
