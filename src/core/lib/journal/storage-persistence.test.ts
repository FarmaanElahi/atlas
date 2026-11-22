import { describe, expect, it } from "vitest";
import type { StorageApi } from "../storage/storage";
import { JOURNAL_LEDGER_KEY, StorageJournalPersistence } from "./storage-persistence";
import type { CapitalEntry } from "./capital";

class MemoryStorage {
  readonly values = new Map<string, unknown>();

  async get<T>(key: string): Promise<T | null> {
    return (this.values.get(key) as T | undefined) ?? null;
  }

  async set<T>(key: string, value: T): Promise<void> {
    this.values.set(key, value);
  }
}

function makeStorage(): { storage: MemoryStorage; api: StorageApi } {
  const store = new MemoryStorage();
  return { storage: store, api: store as unknown as StorageApi };
}

function entry(id: string, amount: number): CapitalEntry {
  return {
    id,
    journalId: "j1",
    accountId: "account-1",
    eventType: "deposit",
    amount,
    at: 1_000,
    notes: "",
    createdAt: 1_000,
  };
}

describe("StorageJournalPersistence capital", () => {
  it("reads an older ledger with no capital array as empty", async () => {
    const { storage, api } = makeStorage();
    storage.values.set(JOURNAL_LEDGER_KEY, {
      version: 3,
      meta: { activeJournalId: "j1", datasetVersion: 1 },
      journals: [],
      trades: [],
      overrides: [],
    });

    const persistence = new StorageJournalPersistence(api);

    await expect(persistence.listCapital("j1")).resolves.toEqual([]);
  });

  it("writes capital into the same ledger key and bumps the version", async () => {
    const { storage, api } = makeStorage();
    const persistence = new StorageJournalPersistence(api);

    await persistence.putCapital(entry("c1", 500_000));

    const raw = storage.values.get(JOURNAL_LEDGER_KEY) as {
      version: number;
      capital: CapitalEntry[];
    };
    expect(raw.version).toBe(4);
    expect(raw.capital).toHaveLength(1);
    await expect(persistence.listCapital("j1")).resolves.toEqual([entry("c1", 500_000)]);
  });

  it("normalizes a missing accountId on old capital entries to empty", async () => {
    const { storage, api } = makeStorage();
    storage.values.set(JOURNAL_LEDGER_KEY, {
      version: 4,
      meta: { activeJournalId: "j1", datasetVersion: 1 },
      journals: [],
      trades: [],
      overrides: [],
      capital: [
        {
          id: "c1",
          journalId: "j1",
          eventType: "deposit",
          amount: 1,
          at: 1,
          notes: "",
          createdAt: 1,
        },
      ],
    });

    const persistence = new StorageJournalPersistence(api);

    await expect(persistence.listCapital("j1")).resolves.toEqual([
      { ...entry("c1", 1), at: 1, createdAt: 1, accountId: "" },
    ]);
  });

  it("deletes one capital entry and keeps the rest", async () => {
    const { api } = makeStorage();
    const persistence = new StorageJournalPersistence(api);
    await persistence.putCapital(entry("c1", 1));
    await persistence.putCapital(entry("c2", 2));

    await persistence.deleteCapital("c1");

    await expect(persistence.listCapital("j1")).resolves.toEqual([entry("c2", 2)]);
  });
});
