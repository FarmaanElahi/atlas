import { describe, expect, it } from "vitest";
import { type ExecutionPersistence, type InsertResult, ExecutionStore } from "./store";
import type { BrokerAccount, Execution, ImportRecord, ParsedExecution } from "./types";

class MemoryExecutions implements ExecutionPersistence {
  accounts = new Map<string, BrokerAccount>();
  executions = new Map<string, Execution>();
  imports = new Map<string, ImportRecord>();
  raw = new Map<string, string>();

  async listAccounts(): Promise<BrokerAccount[]> {
    return [...this.accounts.values()];
  }

  async getAccount(id: string): Promise<BrokerAccount | null> {
    return this.accounts.get(id) ?? null;
  }

  async putAccount(account: BrokerAccount): Promise<void> {
    this.accounts.set(account.id, account);
  }

  async deleteAccount(accountId: string): Promise<void> {
    this.accounts.delete(accountId);
    for (const [id, execution] of [...this.executions]) {
      if (execution.accountId === accountId) this.executions.delete(id);
    }
    for (const [id, record] of [...this.imports]) {
      if (record.accountId !== accountId) continue;
      this.imports.delete(id);
      this.raw.delete(id);
    }
  }

  async listExecutions(accountId: string): Promise<Execution[]> {
    return [...this.executions.values()].filter((execution) => execution.accountId === accountId);
  }

  async listAllExecutions(): Promise<Execution[]> {
    return [...this.executions.values()];
  }

  async insertExecutions(executions: Execution[]): Promise<InsertResult> {
    let inserted = 0;
    let duplicates = 0;
    for (const execution of executions) {
      if (this.executions.has(execution.id)) {
        duplicates += 1;
        continue;
      }
      this.executions.set(execution.id, execution);
      inserted += 1;
    }
    return { inserted, duplicates };
  }

  async countExecutions(accountId: string, executionIds: string[]): Promise<number> {
    return executionIds.filter((id) => {
      const execution = this.executions.get(id);
      return execution !== undefined && execution.accountId === accountId;
    }).length;
  }

  async putImport(record: ImportRecord, raw: string | null): Promise<void> {
    this.imports.set(record.id, record);
    if (raw !== null) this.raw.set(record.id, raw);
  }

  async listImports(accountId?: string): Promise<ImportRecord[]> {
    const records = [...this.imports.values()];
    return accountId === undefined
      ? records
      : records.filter((record) => record.accountId === accountId);
  }
}

function parsed(partial: Partial<ParsedExecution> & { brokerTradeId: string }): ParsedExecution {
  return {
    broker: "zerodha",
    orderId: `o-${partial.brokerTradeId}`,
    symbol: { exchange: "NSE", tradingSymbol: "RELIANCE" },
    side: "buy",
    quantity: 10,
    price: 100,
    fee: 0,
    product: "unknown",
    executedAt: 1_000,
    ...partial,
  };
}

function setup(): { persistence: MemoryExecutions; store: ExecutionStore } {
  const persistence = new MemoryExecutions();
  return { persistence, store: new ExecutionStore(persistence, () => 1_700_000_000_000) };
}

const JOURNAL = "journal-1";

async function account(store: ExecutionStore): Promise<BrokerAccount> {
  return store.addAccount(JOURNAL, { broker: "zerodha", accountId: "AB1234", label: "Zerodha" });
}

describe("ExecutionStore accounts", () => {
  it("creates a journal-scoped account with a label", async () => {
    const { store } = setup();
    const created = await account(store);

    expect(created).toMatchObject({
      journalId: JOURNAL,
      broker: "zerodha",
      accountId: "AB1234",
      label: "Zerodha",
    });
    expect(await store.listAccounts(JOURNAL)).toHaveLength(1);
    expect(await store.listAccounts("journal-2")).toHaveLength(0);
  });

  it("reuses the same broker and client id inside one journal", async () => {
    const { store } = setup();
    const first = await account(store);
    const second = await store.addAccount(JOURNAL, {
      broker: "zerodha",
      accountId: " AB1234 ",
      label: "Renamed",
    });

    expect(second.id).toBe(first.id);
    expect(second.label).toBe("Zerodha");
  });

  it("allows the same broker client id in two journals with different ids", async () => {
    const { store } = setup();
    const first = await account(store);
    const second = await store.addAccount("journal-2", {
      broker: "zerodha",
      accountId: "AB1234",
      label: "Second book",
    });

    expect(second.id).not.toBe(first.id);
    expect(second.journalId).toBe("journal-2");
  });

  it("adopts a legacy account into the active journal", async () => {
    const { persistence, store } = setup();
    persistence.accounts.set("zerodha:LEGACY", {
      id: "zerodha:LEGACY",
      broker: "zerodha",
      accountId: "LEGACY",
      createdAt: 1,
    } as BrokerAccount);

    const accounts = await store.listAccounts(JOURNAL);

    expect(accounts[0]).toMatchObject({
      id: "zerodha:LEGACY",
      journalId: JOURNAL,
      label: "LEGACY",
    });
    expect(await store.listAccounts("journal-2")).toHaveLength(0);
  });
});

describe("ExecutionStore imports", () => {
  it("ingests executions and dedupes the same broker trade id", async () => {
    const { store } = setup();
    const accountRecord = await account(store);
    const input = {
      accountId: accountRecord.id,
      fileName: "tradebook.csv",
      raw: "csv",
      totalRows: 1,
      errors: [],
      executions: [parsed({ brokerTradeId: "1" })],
    };

    expect((await store.commitImport(input)).inserted).toBe(1);
    expect((await store.commitImport(input)).duplicates).toBe(1);
    expect(await store.listExecutions()).toHaveLength(1);
  });

  it("refuses an import without an existing account", async () => {
    const { store } = setup();

    await expect(
      store.commitImport({
        accountId: "missing",
        fileName: "tradebook.csv",
        raw: "",
        totalRows: 1,
        errors: [],
        executions: [parsed({ brokerTradeId: "1" })],
      }),
    ).rejects.toThrow(/belongs to this journal/);
  });

  it("refuses a tradebook whose broker does not match the account", async () => {
    const { store } = setup();
    const accountRecord = await account(store);

    await expect(
      store.commitImport({
        accountId: accountRecord.id,
        fileName: "tradebook.csv",
        raw: "",
        totalRows: 1,
        errors: [],
        executions: [parsed({ brokerTradeId: "1", broker: "dhan" })],
      }),
    ).rejects.toThrow(/does not match/);
  });

  it("counts how many ids already exist", async () => {
    const { store } = setup();
    const accountRecord = await account(store);
    await store.commitImport({
      accountId: accountRecord.id,
      fileName: "tradebook.csv",
      raw: "",
      totalRows: 1,
      errors: [],
      executions: [parsed({ brokerTradeId: "1" })],
    });

    await expect(store.countExisting(accountRecord.id, ["1", "2"])).resolves.toBe(1);
  });

  it("filters executions by id", async () => {
    const { store } = setup();
    const accountRecord = await account(store);
    await store.commitImport({
      accountId: accountRecord.id,
      fileName: "tradebook.csv",
      raw: "",
      totalRows: 2,
      errors: [],
      executions: [
        parsed({ brokerTradeId: "1", side: "buy", executedAt: 1_000 }),
        parsed({ brokerTradeId: "2", side: "sell", executedAt: 2_000 }),
      ],
    });

    const fills = await store.listExecutions({
      executionIds: [`${accountRecord.id}|1`],
    });
    expect(fills).toHaveLength(1);
    expect(fills[0]).toMatchObject({ brokerTradeId: "1" });
  });

  it("deletes an account with its executions and imports", async () => {
    const { store } = setup();
    const accountRecord = await account(store);
    await store.commitImport({
      accountId: accountRecord.id,
      fileName: "tradebook.csv",
      raw: "csv",
      totalRows: 1,
      errors: [],
      executions: [parsed({ brokerTradeId: "1" })],
    });

    await store.deleteAccount(accountRecord.id);

    expect(await store.listExecutions()).toHaveLength(0);
    expect(await store.listImports()).toHaveLength(0);
    expect(await store.listAccounts(JOURNAL)).toHaveLength(0);
  });
});
