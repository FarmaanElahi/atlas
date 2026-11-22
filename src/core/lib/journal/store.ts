import type {
  BrokerAccount,
  BrokerId,
  CommitImportInput,
  CreateAccountInput,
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
  getAccount(id: string): Promise<BrokerAccount | null>;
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

export function accountKeyOf(journalId: string, broker: BrokerId, accountId: string): string {
  return `${journalId}|${broker}:${accountId.trim()}`;
}

/** Accounts, executions, and imports. Trades are handled by `LedgerStore`. */
export class ExecutionStore {
  constructor(
    private readonly persistence: ExecutionPersistence,
    private readonly now: () => number = () => Date.now(),
  ) {}

  /**
   * Legacy accounts predate journal scoping. They join the active journal on
   * first read; their ids and execution ids stay stable.
   */
  async listAccounts(journalId: string): Promise<BrokerAccount[]> {
    const accounts = await this.persistence.listAccounts();
    const visible: BrokerAccount[] = [];

    for (const account of accounts) {
      if (!account.journalId) {
        const label = (account as { label?: string }).label?.trim() ?? "";
        const adopted: BrokerAccount = {
          ...account,
          journalId,
          label: label === "" ? account.accountId : label,
        };
        await this.persistence.putAccount(adopted);
        visible.push(adopted);
      } else if (account.journalId === journalId) {
        visible.push(account);
      }
    }

    return visible.sort((a, b) => a.createdAt - b.createdAt);
  }

  getAccount(id: string): Promise<BrokerAccount | null> {
    return this.persistence.getAccount(id);
  }

  async addAccount(journalId: string, input: CreateAccountInput): Promise<BrokerAccount> {
    const accountId = input.accountId.trim();
    if (accountId === "") throw new Error("A broker client id is required");

    const existing = await this.listAccounts(journalId);
    const match = existing.find(
      (account) => account.broker === input.broker && account.accountId === accountId,
    );
    if (match) return match;

    const label = input.label?.trim() ?? "";
    const account: BrokerAccount = {
      id: accountKeyOf(journalId, input.broker, accountId),
      journalId,
      broker: input.broker,
      accountId,
      label: label === "" ? accountId : label,
      createdAt: this.now(),
    };

    await this.persistence.putAccount(account);
    return account;
  }

  async deleteAccount(accountId: string): Promise<void> {
    await this.persistence.deleteAccount(accountId);
  }

  async countExisting(accountId: string, brokerTradeIds: string[]): Promise<number> {
    if (brokerTradeIds.length === 0) return 0;
    const executionIds = brokerTradeIds.map((brokerTradeId) => `${accountId}|${brokerTradeId}`);
    return this.persistence.countExecutions(accountId, executionIds);
  }

  async commitImport(input: CommitImportInput): Promise<ImportResult> {
    const account = await this.persistence.getAccount(input.accountId);
    if (!account) throw new Error("Choose an account that belongs to this journal.");
    if (input.executions.some((execution) => execution.broker !== account.broker)) {
      throw new Error("The tradebook broker does not match the account.");
    }

    const importId = nextId("import", this.now());
    const executions = input.executions.map((execution) =>
      this.stamp(execution, account.id, importId),
    );
    const { inserted, duplicates } = await this.persistence.insertExecutions(executions);

    const record: ImportRecord = {
      id: importId,
      accountId: account.id,
      adapterId: account.broker,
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

  async listImports(accountIds?: readonly string[]): Promise<ImportRecord[]> {
    const records = await this.persistence.listImports();
    const filtered =
      accountIds === undefined
        ? records
        : records.filter((record) => accountIds.includes(record.accountId));
    return filtered.sort((a, b) => b.importedAt - a.importedAt);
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
