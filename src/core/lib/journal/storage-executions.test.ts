import { describe, expect, it } from "vitest";
import type { StorageApi } from "../storage/storage";
import { ExecutionStore } from "./store";
import { EXECUTION_LEDGER_KEY, StorageExecutionPersistence } from "./storage-executions";

class MemoryStorage {
  readonly values = new Map<string, unknown>();

  async get<T>(key: string): Promise<T | null> {
    return (this.values.get(key) as T | undefined) ?? null;
  }

  async set<T>(key: string, value: T): Promise<void> {
    this.values.set(key, value);
  }
}

function setup(): { storage: MemoryStorage; store: ExecutionStore } {
  const storage = new MemoryStorage();
  return {
    storage,
    store: new ExecutionStore(
      new StorageExecutionPersistence(storage as unknown as StorageApi),
      () => 1_700_000_000_000,
    ),
  };
}

describe("StorageExecutionPersistence migration", () => {
  it("adopts a legacy account into the active journal and persists the scope", async () => {
    const { storage, store } = setup();
    storage.values.set(EXECUTION_LEDGER_KEY, {
      version: 2,
      accounts: [{ id: "zerodha:AB1234", broker: "zerodha", accountId: "AB1234", createdAt: 1 }],
      executions: [],
      imports: [],
      raw: {},
    });

    const accounts = await store.listAccounts("journal-1");

    expect(accounts).toEqual([
      {
        id: "zerodha:AB1234",
        journalId: "journal-1",
        broker: "zerodha",
        accountId: "AB1234",
        label: "AB1234",
        createdAt: 1,
      },
    ]);

    const persisted = storage.values.get(EXECUTION_LEDGER_KEY) as {
      version: number;
      accounts: Array<{ journalId: string; label: string }>;
    };
    expect(persisted.version).toBe(3);
    expect(persisted.accounts[0]).toMatchObject({ journalId: "journal-1", label: "AB1234" });
  });

  it("keeps a modern account scoped to its journal", async () => {
    const { storage, store } = setup();
    storage.values.set(EXECUTION_LEDGER_KEY, {
      version: 3,
      accounts: [
        {
          id: "journal-2|zerodha:AB1234",
          journalId: "journal-2",
          broker: "zerodha",
          accountId: "AB1234",
          label: "Second book",
          createdAt: 1,
        },
      ],
      executions: [],
      imports: [],
      raw: {},
    });

    expect(await store.listAccounts("journal-1")).toEqual([]);
    expect(await store.listAccounts("journal-2")).toHaveLength(1);
  });
});
