import { deriveTrades } from "./matching";
import { summarizeTrades } from "./summary";
import type {
  AnnotationMap,
  BrokerAccount,
  BrokerId,
  CommitImportInput,
  Execution,
  ExecutionQuery,
  ImportRecord,
  ImportResult,
  Journal,
  JournalMeta,
  MatchingPolicy,
  ParsedExecution,
  Trade,
  TradePage,
  TradeQuery,
} from "./types";

export interface JournalState {
  journal: Journal;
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
  putJournal(journal: Journal): Promise<void>;

  listAccounts(): Promise<BrokerAccount[]>;
  putAccount(account: BrokerAccount): Promise<void>;
  /** Removes the account, its executions, its imports, and its annotations. */
  deleteAccount(accountId: string): Promise<void>;

  listExecutions(accountId: string): Promise<Execution[]>;
  listAllExecutions(): Promise<Execution[]>;
  insertExecutions(executions: Execution[]): Promise<InsertResult>;
  countExecutions(accountId: string, executionIds: string[]): Promise<number>;

  putImport(record: ImportRecord, raw: string | null): Promise<void>;
  listImports(accountId?: string): Promise<ImportRecord[]>;

  listAnnotations(): Promise<AnnotationMap>;
  putAnnotation(tradeKey: string, notes: string): Promise<void>;
}

let idSequence = 0;

function nextId(prefix: string, at: number): string {
  idSequence += 1;
  return `${prefix}-${at}-${idSequence}`;
}

export function accountKeyOf(broker: BrokerId, accountId: string): string {
  return `${broker}:${accountId.trim()}`;
}

function sortValue(trade: Trade, field: keyof Trade): number | string {
  const value = trade[field];
  if (typeof value === "number" || typeof value === "string") return value;
  return "";
}

function compareTrades(a: Trade, b: Trade, field: keyof Trade): number {
  const left = sortValue(a, field);
  const right = sortValue(b, field);
  if (typeof left === "number" && typeof right === "number") return left - right;
  return String(left).localeCompare(String(right));
}

/**
 * Journal orchestration. It owns derivation and the write rules; the database
 * only stores bytes.
 *
 * Trades are never persisted. Every read re-derives from executions, which is
 * what makes a live matching-policy change and a parser replay safe.
 */
export class JournalStore {
  private memo: { key: string; trades: Trade[] } | null = null;

  constructor(
    private readonly persistence: JournalPersistence,
    private readonly now: () => number = () => Date.now(),
  ) {}

  async state(): Promise<JournalState> {
    const { journal } = await this.ensureJournal();
    return { journal, accounts: await this.persistence.listAccounts() };
  }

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
    await this.bumpVersion();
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
    await this.bumpVersion();

    return { importId, inserted, duplicates, errors: input.errors };
  }

  async listImports(accountId?: string): Promise<ImportRecord[]> {
    const records = await this.persistence.listImports(accountId);
    return records.sort((a, b) => b.importedAt - a.importedAt);
  }

  async listTrades(query: TradeQuery = {}): Promise<TradePage> {
    const { journal, meta } = await this.ensureJournal();
    const trades = await this.tradesFor(journal, meta.datasetVersion, query.accountIds);

    const field = query.sort?.field ?? "openedAt";
    const descending = query.sort?.descending ?? true;
    const sorted = [...trades].sort((a, b) => {
      const order = compareTrades(a, b, field);
      return descending ? -order : order;
    });

    const offset = Math.max(0, query.offset ?? 0);
    const limit = query.limit === undefined ? sorted.length : Math.max(0, query.limit);

    return {
      trades: sorted.slice(offset, offset + limit),
      totals: summarizeTrades(sorted),
      total: sorted.length,
    };
  }

  async listExecutions(query: ExecutionQuery = {}): Promise<Execution[]> {
    const executions = await this.persistence.listAllExecutions();
    const selected = query.accountIds;
    const filtered = selected
      ? executions.filter((execution) => selected.includes(execution.accountId))
      : executions;

    filtered.sort((a, b) => b.executedAt - a.executedAt);

    const offset = Math.max(0, query.offset ?? 0);
    const limit = query.limit === undefined ? filtered.length : Math.max(0, query.limit);
    return filtered.slice(offset, offset + limit);
  }

  async setPolicy(policy: MatchingPolicy): Promise<Journal> {
    const { journal } = await this.ensureJournal();
    if (journal.policy === policy) return journal;

    const updated: Journal = { ...journal, policy };
    await this.persistence.putJournal(updated);
    await this.bumpVersion();
    return updated;
  }

  async setAnnotation(tradeKey: string, notes: string): Promise<void> {
    await this.persistence.putAnnotation(tradeKey, notes);
  }

  async listAnnotations(): Promise<AnnotationMap> {
    return this.persistence.listAnnotations();
  }

  private stamp(execution: ParsedExecution, accountId: string, importId: string): Execution {
    return {
      ...execution,
      id: `${accountId}|${execution.brokerTradeId}`,
      accountId,
      importId,
    };
  }

  private async tradesFor(
    journal: Journal,
    datasetVersion: number,
    accountIds: string[] | undefined,
  ): Promise<Trade[]> {
    const key = [journal.id, journal.policy, datasetVersion].join("|");
    if (this.memo && this.memo.key === key) {
      return accountIds
        ? this.memo.trades.filter((t) => accountIds.includes(t.accountId))
        : this.memo.trades;
    }

    const executions = await this.persistence.listAllExecutions();
    const trades = deriveTrades(executions, journal.policy);
    this.memo = { key, trades };
    return accountIds ? trades.filter((trade) => accountIds.includes(trade.accountId)) : trades;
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
      policy: "fifo",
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

  private async bumpVersion(): Promise<void> {
    const meta = await this.readMeta();
    await this.persistence.writeMeta({
      activeJournalId: meta.activeJournalId,
      datasetVersion: meta.datasetVersion + 1,
    });
    this.memo = null;
  }
}
