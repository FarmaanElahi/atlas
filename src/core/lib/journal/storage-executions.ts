import type { StorageApi } from "../storage/storage";
import type { ExecutionPersistence, InsertResult } from "./store";
import type { BrokerAccount, Execution, ImportRecord } from "./types";

export const EXECUTION_LEDGER_KEY = "atlas.journal.v2.executions";
const LEDGER_VERSION = 3;

interface ExecutionRecord {
  version: number;
  accounts: BrokerAccount[];
  executions: Execution[];
  imports: ImportRecord[];
  /** Retained CSV text, keyed by import id. */
  raw: Record<string, string>;
}

function emptyRecord(): ExecutionRecord {
  return { version: LEDGER_VERSION, accounts: [], executions: [], imports: [], raw: {} };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseRecord(source: unknown): ExecutionRecord {
  if (!isRecord(source)) return emptyRecord();

  const accounts = Array.isArray(source.accounts)
    ? (source.accounts as BrokerAccount[]).map((account) => {
        const legacy = account as BrokerAccount & { journalId?: string; label?: string };
        return {
          ...account,
          journalId: typeof legacy.journalId === "string" ? legacy.journalId : "",
          label:
            typeof legacy.label === "string" && legacy.label.trim() !== ""
              ? legacy.label
              : account.accountId,
        };
      })
    : [];

  return {
    version: LEDGER_VERSION,
    accounts,
    executions: Array.isArray(source.executions) ? (source.executions as Execution[]) : [],
    imports: Array.isArray(source.imports) ? (source.imports as ImportRecord[]) : [],
    raw: isRecord(source.raw) ? (source.raw as Record<string, string>) : {},
  };
}

/**
 * The CSV execution ledger in `chrome.storage.local`, one key. Kept apart from
 * the trade ledger so editing a trade never rewrites imported fills.
 */
export class StorageExecutionPersistence implements ExecutionPersistence {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly storage: StorageApi) {}

  listAccounts(): Promise<BrokerAccount[]> {
    return this.read((record) => [...record.accounts]);
  }

  getAccount(id: string): Promise<BrokerAccount | null> {
    return this.read((record) => record.accounts.find((account) => account.id === id) ?? null);
  }

  async putAccount(account: BrokerAccount): Promise<void> {
    await this.mutate((record) => {
      const index = record.accounts.findIndex((item) => item.id === account.id);
      if (index === -1) record.accounts.push(account);
      else record.accounts[index] = account;
    });
  }

  async deleteAccount(accountId: string): Promise<void> {
    await this.mutate((record) => {
      record.accounts = record.accounts.filter((account) => account.id !== accountId);
      record.executions = record.executions.filter(
        (execution) => execution.accountId !== accountId,
      );

      const removed = record.imports.filter((item) => item.accountId === accountId);
      record.imports = record.imports.filter((item) => item.accountId !== accountId);
      for (const item of removed) delete record.raw[item.id];
    });
  }

  listExecutions(accountId: string): Promise<Execution[]> {
    return this.read((record) =>
      record.executions.filter((execution) => execution.accountId === accountId),
    );
  }

  listAllExecutions(): Promise<Execution[]> {
    return this.read((record) => [...record.executions]);
  }

  async insertExecutions(executions: Execution[]): Promise<InsertResult> {
    if (executions.length === 0) return { inserted: 0, duplicates: 0 };

    let inserted = 0;
    let duplicates = 0;

    await this.mutate((record) => {
      const existing = new Set(record.executions.map((execution) => execution.id));
      for (const execution of executions) {
        if (existing.has(execution.id)) {
          duplicates += 1;
          continue;
        }
        record.executions.push(execution);
        existing.add(execution.id);
        inserted += 1;
      }
    });

    return { inserted, duplicates };
  }

  countExecutions(accountId: string, executionIds: string[]): Promise<number> {
    return this.read((record) => {
      const existing = new Set(
        record.executions
          .filter((execution) => execution.accountId === accountId)
          .map((execution) => execution.id),
      );
      return executionIds.filter((id) => existing.has(id)).length;
    });
  }

  async putImport(record: ImportRecord, raw: string | null): Promise<void> {
    await this.mutate((record2) => {
      const index = record2.imports.findIndex((item) => item.id === record.id);
      if (index === -1) record2.imports.push(record);
      else record2.imports[index] = record;
      if (raw !== null) record2.raw[record.id] = raw;
    });
  }

  listImports(accountId?: string): Promise<ImportRecord[]> {
    return this.read((record) =>
      accountId === undefined
        ? [...record.imports]
        : record.imports.filter((item) => item.accountId === accountId),
    );
  }

  private enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const run = this.queue.then(operation);
    this.queue = run.catch(() => undefined);
    return run;
  }

  private read<T>(select: (record: ExecutionRecord) => T): Promise<T> {
    return this.enqueue(async () => {
      const raw = await this.storage.get<unknown>(EXECUTION_LEDGER_KEY);
      return select(parseRecord(raw));
    });
  }

  private mutate(change: (record: ExecutionRecord) => void): Promise<void> {
    return this.enqueue(async () => {
      const raw = await this.storage.get<unknown>(EXECUTION_LEDGER_KEY);
      const record = parseRecord(raw);
      change(record);
      await this.storage.set(EXECUTION_LEDGER_KEY, record);
    });
  }
}
