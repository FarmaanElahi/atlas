import { JOURNAL_DB_NAME, JOURNAL_DB_VERSION } from "@atlas/core/lib/journal/protocol";
import type { InsertResult, JournalPersistence } from "@atlas/core/lib/journal/store";
import type {
  AnnotationMap,
  BrokerAccount,
  Execution,
  ImportRecord,
  Journal,
  JournalMeta,
} from "@atlas/core/lib/journal/types";

const META_STORE = "meta";
const JOURNALS_STORE = "journals";
const ACCOUNTS_STORE = "accounts";
const EXECUTIONS_STORE = "executions";
const IMPORTS_STORE = "imports";
const IMPORT_RAW_STORE = "importsRaw";
const ANNOTATIONS_STORE = "annotations";

const ACCOUNT_INDEX = "accountId";

interface MetaRecord extends JournalMeta {
  key: string;
}

interface ImportRawRecord {
  importId: string;
  raw: string;
}

interface AnnotationRecord {
  tradeKey: string;
  notes: string;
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
  const result = await body(transaction);
  await transactionDone(transaction);
  return result;
}

let databasePromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (databasePromise) return databasePromise;

  databasePromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(JOURNAL_DB_NAME, JOURNAL_DB_VERSION);

    request.onupgradeneeded = () => {
      const database = request.result;

      if (!database.objectStoreNames.contains(META_STORE)) {
        database.createObjectStore(META_STORE, { keyPath: "key" });
      }

      if (!database.objectStoreNames.contains(JOURNALS_STORE)) {
        database.createObjectStore(JOURNALS_STORE, { keyPath: "id" });
      }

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

      if (!database.objectStoreNames.contains(ANNOTATIONS_STORE)) {
        database.createObjectStore(ANNOTATIONS_STORE, { keyPath: "tradeKey" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Cannot open the journal database"));
  });

  return databasePromise;
}

/**
 * IndexedDB persistence for the journal store, running in the extension
 * service worker. The bytes live under the extension origin, never the broker
 * page's origin.
 */
export class IndexedDbPersistence implements JournalPersistence {
  async readMeta(): Promise<JournalMeta | null> {
    const database = await openDatabase();
    const record = await run(database, [META_STORE], "readonly", (transaction) =>
      requestResult<MetaRecord | undefined>(
        transaction.objectStore(META_STORE).get("meta") as IDBRequest<MetaRecord | undefined>,
      ),
    );

    if (!record) return null;
    return { activeJournalId: record.activeJournalId, datasetVersion: record.datasetVersion };
  }

  async writeMeta(meta: JournalMeta): Promise<void> {
    const database = await openDatabase();
    await run(database, [META_STORE], "readwrite", (transaction) =>
      requestResult(
        transaction.objectStore(META_STORE).put({ key: "meta", ...meta } satisfies MetaRecord),
      ),
    );
  }

  async getJournal(id: string): Promise<Journal | null> {
    const database = await openDatabase();
    const record = await run(database, [JOURNALS_STORE], "readonly", (transaction) =>
      requestResult<Journal | undefined>(
        transaction.objectStore(JOURNALS_STORE).get(id) as IDBRequest<Journal | undefined>,
      ),
    );
    return record ?? null;
  }

  async putJournal(journal: Journal): Promise<void> {
    const database = await openDatabase();
    await run(database, [JOURNALS_STORE], "readwrite", (transaction) =>
      requestResult(transaction.objectStore(JOURNALS_STORE).put(journal)),
    );
  }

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
      [ACCOUNTS_STORE, EXECUTIONS_STORE, IMPORTS_STORE, IMPORT_RAW_STORE, ANNOTATIONS_STORE],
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

        const annotations = transaction.objectStore(ANNOTATIONS_STORE);
        const annotationsToDelete = await requestResult(annotations.getAllKeys());

        for (const key of annotationsToDelete) {
          if (String(key).startsWith(`${accountId}|`)) annotations.delete(key);
        }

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
    const matched = executionIds.filter((id) => existing.has(id));
    return matched.length;
  }

  async putImport(record: ImportRecord, raw: string | null): Promise<void> {
    const database = await openDatabase();
    await run(database, [IMPORTS_STORE, IMPORT_RAW_STORE], "readwrite", (transaction) => {
      const store = transaction.objectStore(IMPORTS_STORE);
      store.put(record);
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
        return requestResult<ImportRecord[]>(store.getAll() as IDBRequest<ImportRecord[]>);
      }
      return requestResult<ImportRecord[]>(
        store.index(ACCOUNT_INDEX).getAll(accountId) as IDBRequest<ImportRecord[]>,
      );
    });
  }

  async listAnnotations(): Promise<AnnotationMap> {
    const database = await openDatabase();
    const records = await run(database, [ANNOTATIONS_STORE], "readonly", (transaction) =>
      requestResult<AnnotationRecord[]>(
        transaction.objectStore(ANNOTATIONS_STORE).getAll() as IDBRequest<AnnotationRecord[]>,
      ),
    );

    const annotations: AnnotationMap = {};
    for (const record of records) annotations[record.tradeKey] = record.notes;
    return annotations;
  }

  async putAnnotation(tradeKey: string, notes: string): Promise<void> {
    const database = await openDatabase();
    await run(database, [ANNOTATIONS_STORE], "readwrite", (transaction) =>
      requestResult(
        transaction
          .objectStore(ANNOTATIONS_STORE)
          .put({ tradeKey, notes } satisfies AnnotationRecord),
      ),
    );
  }
}
