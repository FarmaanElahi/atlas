import { JOURNAL_DB_NAME, JOURNAL_DB_VERSION } from "@atlas/core/lib/journal/protocol";
import type { ExecutionPersistence, InsertResult } from "@atlas/core/lib/journal/store";
import type { BrokerAccount, Execution, ImportRecord } from "@atlas/core/lib/journal/types";

const ACCOUNTS_STORE = "accounts";
const EXECUTIONS_STORE = "executions";
const IMPORTS_STORE = "imports";
const IMPORT_RAW_STORE = "importsRaw";
const ACCOUNT_INDEX = "accountId";

interface ImportRawRecord {
  importId: string;
  raw: string;
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () =>
      reject(transaction.error ?? new Error("IndexedDB transaction aborted"));
    transaction.onerror = () =>
      reject(transaction.error ?? new Error("IndexedDB transaction failed"));
  });
}

async function run<T>(
  database: IDBDatabase,
  stores: string[],
  mode: IDBTransactionMode,
  body: (transaction: IDBTransaction) => Promise<T>,
): Promise<T> {
  const transaction = database.transaction(stores, mode);
  // Attach completion before awaiting the request so a fast transaction cannot
  // finish before the listener exists.
  const completion = transactionDone(transaction);
  const result = await body(transaction);
  await completion;
  return result;
}

let databasePromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (databasePromise) return databasePromise;

  databasePromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(JOURNAL_DB_NAME, JOURNAL_DB_VERSION);

    request.onupgradeneeded = () => {
      const database = request.result;

      if (!database.objectStoreNames.contains(ACCOUNTS_STORE)) {
        database.createObjectStore(ACCOUNTS_STORE, { keyPath: "id" });
      }

      if (!database.objectStoreNames.contains(EXECUTIONS_STORE)) {
        const store = database.createObjectStore(EXECUTIONS_STORE, { keyPath: "id" });
        store.createIndex(ACCOUNT_INDEX, "accountId");
      }

      if (!database.objectStoreNames.contains(IMPORTS_STORE)) {
        const store = database.createObjectStore(IMPORTS_STORE, { keyPath: "id" });
        store.createIndex(ACCOUNT_INDEX, "accountId");
      }

      if (!database.objectStoreNames.contains(IMPORT_RAW_STORE)) {
        database.createObjectStore(IMPORT_RAW_STORE, { keyPath: "importId" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Cannot open the execution database"));
  });

  return databasePromise;
}

/**
 * The CSV execution ledger, in the extension-origin IndexedDB of the service
 * worker. The journal ledger does not use this database.
 */
export class IndexedDbExecutionPersistence implements ExecutionPersistence {
  async listAccounts(): Promise<BrokerAccount[]> {
    const database = await openDatabase();
    return run(database, [ACCOUNTS_STORE], "readonly", (transaction) =>
      requestResult(
        transaction.objectStore(ACCOUNTS_STORE).getAll() as IDBRequest<BrokerAccount[]>,
      ),
    );
  }

  async putAccount(account: BrokerAccount): Promise<void> {
    const database = await openDatabase();
    await run(database, [ACCOUNTS_STORE], "readwrite", (transaction) =>
      requestResult(transaction.objectStore(ACCOUNTS_STORE).put(account)),
    );
  }

  async deleteAccount(accountId: string): Promise<void> {
    const database = await openDatabase();

    await run(
      database,
      [ACCOUNTS_STORE, EXECUTIONS_STORE, IMPORTS_STORE, IMPORT_RAW_STORE],
      "readwrite",
      async (transaction) => {
        const executions = transaction.objectStore(EXECUTIONS_STORE);
        const imports = transaction.objectStore(IMPORTS_STORE);
        const importKeys = await requestResult(imports.index(ACCOUNT_INDEX).getAllKeys(accountId));

        for (const key of importKeys) {
          imports.delete(key);
          transaction.objectStore(IMPORT_RAW_STORE).delete(key);
        }

        const executionKeys = await requestResult(
          executions.index(ACCOUNT_INDEX).getAllKeys(accountId),
        );

        for (const key of executionKeys) executions.delete(key);

        transaction.objectStore(ACCOUNTS_STORE).delete(accountId);
      },
    );
  }

  async listExecutions(accountId: string): Promise<Execution[]> {
    const database = await openDatabase();
    return run(database, [EXECUTIONS_STORE], "readonly", (transaction) =>
      requestResult(
        transaction
          .objectStore(EXECUTIONS_STORE)
          .index(ACCOUNT_INDEX)
          .getAll(accountId) as IDBRequest<Execution[]>,
      ),
    );
  }

  async listAllExecutions(): Promise<Execution[]> {
    const database = await openDatabase();
    return run(database, [EXECUTIONS_STORE], "readonly", (transaction) =>
      requestResult(transaction.objectStore(EXECUTIONS_STORE).getAll() as IDBRequest<Execution[]>),
    );
  }

  async insertExecutions(executions: Execution[]): Promise<InsertResult> {
    if (executions.length === 0) return { inserted: 0, duplicates: 0 };

    const database = await openDatabase();
    const existing = new Set(
      (
        await run(database, [EXECUTIONS_STORE], "readonly", (transaction) =>
          requestResult<IDBValidKey[]>(transaction.objectStore(EXECUTIONS_STORE).getAllKeys()),
        )
      ).map(String),
    );

    const fresh = executions.filter((execution) => !existing.has(execution.id));

    if (fresh.length > 0) {
      await run(database, [EXECUTIONS_STORE], "readwrite", async (transaction) => {
        const store = transaction.objectStore(EXECUTIONS_STORE);
        for (const execution of fresh) store.add(execution);
      });
    }

    return { inserted: fresh.length, duplicates: executions.length - fresh.length };
  }

  async countExecutions(accountId: string, executionIds: string[]): Promise<number> {
    const database = await openDatabase();
    const keys = await run(database, [EXECUTIONS_STORE], "readonly", (transaction) =>
      requestResult<IDBValidKey[]>(transaction.objectStore(EXECUTIONS_STORE).getAllKeys()),
    );

    const existing = new Set(keys.map(String));
    return executionIds.filter((id) => existing.has(id)).length;
  }

  async putImport(record: ImportRecord, raw: string | null): Promise<void> {
    const database = await openDatabase();
    await run(database, [IMPORTS_STORE, IMPORT_RAW_STORE], "readwrite", (transaction) => {
      transaction.objectStore(IMPORTS_STORE).put(record);
      if (raw !== null) {
        transaction
          .objectStore(IMPORT_RAW_STORE)
          .put({ importId: record.id, raw } satisfies ImportRawRecord);
      }
      return Promise.resolve();
    });
  }

  async listImports(accountId?: string): Promise<ImportRecord[]> {
    const database = await openDatabase();
    return run(database, [IMPORTS_STORE], "readonly", (transaction) => {
      const store = transaction.objectStore(IMPORTS_STORE);
      if (accountId === undefined) {
        return requestResult(store.getAll() as IDBRequest<ImportRecord[]>);
      }
      return requestResult(
        store.index(ACCOUNT_INDEX).getAll(accountId) as IDBRequest<ImportRecord[]>,
      );
    });
  }
}
