import type {
  BrokerAccount,
  BrokerId,
  CommitImportInput,
  Execution,
  ExecutionQuery,
  ImportRecord,
  ImportResult,
  ParsedExecution,
} from "./types";

export interface InsertResult {
  inserted: number;
  duplicates: number;
}

/**
 * The CSV execution ledger. Journals and trades are not stored here; they live
 * in `chrome.storage.local` through the journal's own persistence.
 */
export interface ExecutionPersistence {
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
}

let idSequence = 0;

function nextId(prefix: string, at: number): string {
  idSequence += 1;
  return `${prefix}-${at}-${idSequence}`;
}

export function accountKeyOf(broker: BrokerId, accountId: string): string {
  return `${broker}:${accountId.trim()}`;
}

/** Accounts, executions, and imports. Trades are handled by `LedgerStore`. */
export class ExecutionStore {
  constructor(
    private readonly persistence: ExecutionPersistence,
    private readonly now: () => number = () => Date.now(),
  ) {}

  async listAccounts(): Promise<BrokerAccount[]> {
    return this.persistence.listAccounts();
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

  private stamp(execution: ParsedExecution, accountId: string, importId: string): Execution {
    return {
      ...execution,
      id: `${accountId}|${execution.brokerTradeId}`,
      accountId,
      importId,
    };
  }
}
