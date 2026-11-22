import type { PlatformSymbol } from "../earnings/types";
import type { BrokerId } from "./brokers";

// The platform symbol shape is shared with the earnings feed: exchange plus
// trading symbol, never a colon-delimited string.
export type { PlatformSymbol };
export type { BrokerId };

export type OrderSide = "buy" | "sell";
export type TradeDirection = "long" | "short";
export type TradeStatus = "open" | "win" | "loss" | "breakeven";
export type ProductBucket = "delivery" | "intraday" | "unknown";
export type MatchingPolicy = "fifo" | "lifo" | "wavg";

export interface Journal {
  id: string;
  name: string;
  createdAt: number;
  /** fifo, lifo, or wavg. Journal-level, applied on every read. */
  policy: MatchingPolicy;
}

export interface BrokerAccount {
  /** Journal-scoped account id. */
  id: string;
  journalId: string;
  broker: BrokerId;
  /** User-supplied broker identifier. Half of the execution dedup key. */
  accountId: string;
  /** Display name; defaults to the client id. */
  label: string;
  createdAt: number;
}

export interface CreateAccountInput {
  broker: BrokerId;
  accountId: string;
  label?: string;
}

export interface ParseError {
  /** 1-based data row, header excluded. */
  row: number;
  reason: string;
}

/** One broker fill as an adapter produces it, before account stamping. */
export interface ParsedExecution {
  broker: BrokerId;
  brokerTradeId: string;
  orderId: string;
  symbol: PlatformSymbol;
  side: OrderSide;
  quantity: number;
  price: number;
  fee: number;
  product: ProductBucket;
  executedAt: number;
}

export interface Execution extends ParsedExecution {
  /** `${accountId}|${brokerTradeId}`. */
  id: string;
  accountId: string;
  importId: string;
}

export interface TradeLeg {
  orderId: string;
  side: OrderSide;
  quantity: number;
  avgPrice: number;
  value: number;
  fee: number;
  executedAt: number;
  fillCount: number;
  executionIds: string[];
}

export interface Trade {
  /** `${accountId}|${exchange}:${tradingSymbol}|${direction}|${openedAt}`. */
  tradeKey: string;
  accountId: string;
  symbol: PlatformSymbol;
  direction: TradeDirection;
  status: TradeStatus;
  quantity: number;
  openQuantity: number;
  avgEntryPrice: number;
  avgExitPrice: number | null;
  grossPnl: number;
  fees: number;
  netPnl: number;
  returnPct: number;
  openedAt: number;
  closedAt: number | null;
  durationMs: number | null;
  executionCount: number;
  legs: TradeLeg[];
}

export interface ParseResult {
  executions: ParsedExecution[];
  errors: ParseError[];
  totalRows: number;
}

export interface CommitImportInput {
  /** Stored journal account id. */
  accountId: string;
  fileName: string;
  raw: string;
  executions: ParsedExecution[];
  errors: ParseError[];
  totalRows: number;
}

export interface JournalMeta {
  activeJournalId: string;
  /** Bumped by every write that changes derivation input. */
  datasetVersion: number;
}

export interface ImportResult {
  importId: string;
  inserted: number;
  duplicates: number;
  errors: ParseError[];
}

export interface ImportRecord {
  id: string;
  accountId: string;
  adapterId: BrokerId;
  fileName: string;
  importedAt: number;
  totalRows: number;
  inserted: number;
  duplicates: number;
  errors: ParseError[];
  hasRaw: boolean;
}

export interface TradeQuery {
  accountIds?: string[];
  limit?: number;
  offset?: number;
  sort?: { field: keyof Trade; descending: boolean };
}

export interface TradeTotals {
  netPnl: number;
  count: number;
  winRate: number;
  avgWin: number;
  avgLoss: number;
}

export interface TradePage {
  trades: Trade[];
  totals: TradeTotals;
  total: number;
}

export interface ExecutionQuery {
  accountIds?: string[];
  /** Restricts the result to these ledger rows. */
  executionIds?: string[];
  limit?: number;
  offset?: number;
}

export type AnnotationMap = Record<string, string>;

/**
 * Matches one bucket: a single account, symbol, and product, in chronological
 * order. Bucketing and cross-account isolation happen in `deriveTrades`, so an
 * engine never sees another account's fills.
 */
export interface MatchingEngine {
  readonly id: MatchingPolicy;
  readonly name: string;
  match(executions: Execution[]): Trade[];
}
