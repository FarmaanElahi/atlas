import { summarizeTrade, totalsOf } from "./trade";
import type {
  Trade,
  TradeInput,
  TradeListQuery,
  TradePage,
  TradeSortField,
  TradeStatus,
  TradeSummary,
} from "./trade";
import type {
  BrokerAccount,
  BrokerId,
  CommitImportInput,
  Execution,
  ExecutionQuery,
  ImportRecord,
  ImportResult,
  Journal,
  JournalMeta,
  ParseError,
  ParsedExecution,
} from "./types";

export interface JournalState {
  journal: Journal;
  journals: Journal[];
  accounts: BrokerAccount[];
}

export interface InsertResult {
  inserted: number;
  duplicates: number;
}

/**
 * Everything the journal store needs from a database. The worker supplies
 * IndexedDB; tests supply an in-memory implementation.
 */
export interface JournalPersistence {
  readMeta(): Promise<JournalMeta | null>;
  writeMeta(meta: JournalMeta): Promise<void>;

  getJournal(id: string): Promise<Journal | null>;
  listJournals(): Promise<Journal[]>;
  putJournal(journal: Journal): Promise<void>;

  listAccounts(): Promise<BrokerAccount[]>;
  putAccount(account: BrokerAccount): Promise<void>;
  /** Removes the account, its executions, and its import records. */
  deleteAccount(accountId: string): Promise<void>;

  listExecutions(accountId: string): Promise<Execution[]>;
  listAllExecutions(): Promise<Execution[]>;
  insertExecutions(executions: Execution[]): Promise<InsertResult>;
  countExecutions(accountId: string, executionIds: string[]): Promise<number>;

  putImport(record: ImportRecord, raw: string | null): Promise<void>;
  listImports(accountId?: string): Promise<ImportRecord[]>;

  listTrades(journalId: string): Promise<Trade[]>;
  getTrade(id: string): Promise<Trade | null>;
  putTrade(trade: Trade): Promise<void>;
  deleteTrade(id: string): Promise<void>;
}

let idSequence = 0;

function nextId(prefix: string, at: number): string {
  idSequence += 1;
  return `${prefix}-${at}-${idSequence}`;
}

export function accountKeyOf(broker: BrokerId, accountId: string): string {
  return `${broker}:${accountId.trim()}`;
}

function sortValue(summary: TradeSummary, field: TradeSortField): number | string {
  switch (field) {
    case "openedAt":
      return summary.openedAt;
    case "symbol":
      return summary.trade.symbol.tradingSymbol;
    case "direction":
      return summary.trade.direction;
    case "netPnl":
      return summary.netPnl;
    case "returnPct":
      return summary.returnPct;
    case "durationMs":
      return summary.durationMs ?? Number.MAX_SAFE_INTEGER;
  }
}

function compareTrades(a: TradeSummary, b: TradeSummary, field: TradeSortField): number {
  const left = sortValue(a, field);
  const right = sortValue(b, field);
  if (typeof left === "number" && typeof right === "number") return left - right;
  return String(left).localeCompare(String(right));
}

/**
 * Journal orchestration.
 *
 * Trades are stored as the trader wrote them. Every summary field — averages,
 * P&L, return, R, status — is derived on read, so a correction to the arithmetic
 * needs no migration.
 */
export class JournalStore {
  constructor(
    private readonly persistence: JournalPersistence,
    private readonly now: () => number = () => Date.now(),
  ) {}

  async state(): Promise<JournalState> {
    const { journal } = await this.ensureJournal();
    return {
      journal,
      journals: await this.persistence.listJournals(),
      accounts: await this.persistence.listAccounts(),
    };
  }

  async createJournal(name: string): Promise<Journal> {
    const trimmed = name.trim();
    if (trimmed === "") throw new Error("A journal name is required");

    const journal: Journal = {
      id: nextId("journal", this.now()),
      name: trimmed,
      createdAt: this.now(),
    };

    await this.persistence.putJournal(journal);

    const meta = await this.readMeta();
    await this.persistence.writeMeta({
      activeJournalId: journal.id,
      datasetVersion: meta.datasetVersion + 1,
    });

    return journal;
  }

  async setActiveJournal(id: string): Promise<void> {
    const journal = await this.persistence.getJournal(id);
    if (!journal) throw new Error("That journal no longer exists.");

    const meta = await this.readMeta();
    await this.persistence.writeMeta({
      activeJournalId: journal.id,
      datasetVersion: meta.datasetVersion + 1,
    });
  }

  // --- Accounts and executions (the separate import path) ---

  async addAccount(input: { broker: BrokerId; accountId: string }): Promise<BrokerAccount> {
    const accountId = input.accountId.trim();
    if (accountId === "") throw new Error("An account id is required");

    const existing = await this.persistence.listAccounts();
    const match = existing.find((account) => account.id === accountKeyOf(input.broker, accountId));
    if (match) return match;

    const account: BrokerAccount = {
      id: accountKeyOf(input.broker, accountId),
      broker: input.broker,
      accountId,
      createdAt: this.now(),
    };

    await this.persistence.putAccount(account);
    return account;
  }

  async clearAccount(accountId: string): Promise<void> {
    await this.persistence.deleteAccount(accountId);
  }

  async countExisting(accountId: string, brokerTradeIds: string[]): Promise<number> {
    if (brokerTradeIds.length === 0) return 0;
    const executionIds = brokerTradeIds.map((brokerTradeId) => `${accountId}|${brokerTradeId}`);
    return this.persistence.countExecutions(accountId, executionIds);
  }

  async commitImport(input: CommitImportInput): Promise<ImportResult> {
    const account = await this.addAccount({
      broker: input.adapterId,
      accountId: input.accountId,
    });

    const importId = nextId("import", this.now());
    const executions = input.executions.map((execution) =>
      this.stamp(execution, account.id, importId),
    );
    const { inserted, duplicates } = await this.persistence.insertExecutions(executions);

    const record: ImportRecord = {
      id: importId,
      accountId: account.id,
      adapterId: input.adapterId,
      fileName: input.fileName,
      importedAt: this.now(),
      totalRows: input.totalRows,
      inserted,
      duplicates,
      errors: input.errors,
      hasRaw: input.raw !== "",
    };

    await this.persistence.putImport(record, input.raw === "" ? null : input.raw);
    return { importId, inserted, duplicates, errors: input.errors };
  }

  async listImports(accountId?: string): Promise<ImportRecord[]> {
    const records = await this.persistence.listImports(accountId);
    return records.sort((a, b) => b.importedAt - a.importedAt);
  }

  async listExecutions(query: ExecutionQuery = {}): Promise<Execution[]> {
    const executions = await this.persistence.listAllExecutions();
    const accountIds = query.accountIds;
    const executionIds = query.executionIds ? new Set(query.executionIds) : null;

    const filtered = executions.filter((execution) => {
      if (accountIds && !accountIds.includes(execution.accountId)) return false;
      if (executionIds && !executionIds.has(execution.id)) return false;
      return true;
    });

    filtered.sort((a, b) => b.executedAt - a.executedAt);

    const offset = Math.max(0, query.offset ?? 0);
    const limit = query.limit === undefined ? filtered.length : Math.max(0, query.limit);
    return filtered.slice(offset, offset + limit);
  }

  // --- Trades (the journal primitive) ---

  async listTrades(query: TradeListQuery = {}): Promise<TradePage> {
    const { journal } = await this.ensureJournal();
    const stored = await this.persistence.listTrades(journal.id);
    const needle = query.symbol?.trim().toLowerCase() ?? "";

    const filtered = stored.filter((trade) => {
      if (query.direction && trade.direction !== query.direction) return false;
      if (query.tag && !trade.tags.includes(query.tag)) return false;
      if (needle && !trade.symbol.tradingSymbol.toLowerCase().includes(needle)) return false;
      return true;
    });

    const summaries = filtered.map((trade) => summarizeTrade(trade));
    const withStatus = query.status
      ? summaries.filter((summary) => summary.status === (query.status as TradeStatus))
      : summaries;

    const field = query.sort?.field ?? "openedAt";
    const descending = query.sort?.descending ?? true;
    const sorted = [...withStatus].sort((a, b) => {
      const order = compareTrades(a, b, field);
      return descending ? -order : order;
    });

    const offset = Math.max(0, query.offset ?? 0);
    const limit = query.limit === undefined ? sorted.length : Math.max(0, query.limit);

    return {
      trades: sorted.slice(offset, offset + limit),
      totals: totalsOf(withStatus),
      total: sorted.length,
    };
  }

  async getTrade(id: string): Promise<TradeSummary | null> {
    const trade = await this.persistence.getTrade(id);
    return trade ? summarizeTrade(trade) : null;
  }

  async createTrade(input: TradeInput): Promise<TradeSummary> {
    const { journal } = await this.ensureJournal();
    const at = this.now();

    const trade: Trade = {
      ...this.normalize(input),
      id: nextId("trade", at),
      journalId: journal.id,
      createdAt: at,
      updatedAt: at,
    };

    await this.persistence.putTrade(trade);
    return summarizeTrade(trade);
  }

  async updateTrade(id: string, input: TradeInput): Promise<TradeSummary> {
    const existing = await this.persistence.getTrade(id);
    if (!existing) throw new Error("That trade no longer exists.");

    const trade: Trade = {
      ...this.normalize(input),
      id: existing.id,
      journalId: existing.journalId,
      createdAt: existing.createdAt,
      updatedAt: this.now(),
    };

    await this.persistence.putTrade(trade);
    return summarizeTrade(trade);
  }

  async deleteTrade(id: string): Promise<void> {
    await this.persistence.deleteTrade(id);
  }

  // --- Internals ---

  private normalize(
    input: TradeInput,
  ): Omit<Trade, "id" | "journalId" | "createdAt" | "updatedAt"> {
    return {
      symbol: {
        exchange: input.symbol.exchange.trim().toUpperCase(),
        tradingSymbol: input.symbol.tradingSymbol.trim().toUpperCase(),
      },
      direction: input.direction,
      fills: input.fills.map((fill) => ({
        id: fill.id,
        side: fill.side,
        quantity: fill.quantity,
        price: fill.price,
        at: fill.at,
        fee: Number.isFinite(fill.fee) ? fill.fee : 0,
      })),
      notes: input.notes.trim(),
      tags: input.tags.map((tag) => tag.trim()).filter((tag) => tag !== ""),
      stopLoss: input.stopLoss,
      target: input.target,
    };
  }

  private stamp(execution: ParsedExecution, accountId: string, importId: string): Execution {
    return {
      ...execution,
      id: `${accountId}|${execution.brokerTradeId}`,
      accountId,
      importId,
    };
  }

  private async ensureJournal(): Promise<{ journal: Journal; meta: JournalMeta }> {
    const meta = await this.readMeta();

    if (meta.activeJournalId !== "") {
      const journal = await this.persistence.getJournal(meta.activeJournalId);
      if (journal) return { journal, meta };
    }

    const journal: Journal = {
      id: nextId("journal", this.now()),
      name: "Default",
      createdAt: this.now(),
    };

    await this.persistence.putJournal(journal);
    const next: JournalMeta = { activeJournalId: journal.id, datasetVersion: meta.datasetVersion };
    await this.persistence.writeMeta(next);
    return { journal, meta: next };
  }

  private async readMeta(): Promise<JournalMeta> {
    const meta = await this.persistence.readMeta();
    return meta ?? { activeJournalId: "", datasetVersion: 0 };
  }
}

export type { TradeSummary };
export type { ParseError };
