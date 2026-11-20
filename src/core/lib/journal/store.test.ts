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

describe("ExecutionStore", () => {
  it("ingests executions and dedupes the same broker trade id", async () => {
    const { store } = setup();
    const input = {
      accountId: "AB1234",
      adapterId: "zerodha" as const,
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

  it("counts how many ids already exist", async () => {
    const { store } = setup();
    await store.commitImport({
      accountId: "AB1234",
      adapterId: "zerodha",
      fileName: "tradebook.csv",
      raw: "",
      totalRows: 1,
      errors: [],
      executions: [parsed({ brokerTradeId: "1" })],
    });

    await expect(store.countExisting("zerodha:AB1234", ["1", "2"])).resolves.toBe(1);
  });

  it("filters executions by id", async () => {
    const { store } = setup();
    await store.commitImport({
      accountId: "AB1234",
      adapterId: "zerodha",
      fileName: "tradebook.csv",
      raw: "",
      totalRows: 2,
      errors: [],
      executions: [
        parsed({ brokerTradeId: "1", side: "buy", executedAt: 1_000 }),
        parsed({ brokerTradeId: "2", side: "sell", executedAt: 2_000 }),
      ],
    });

    const fills = await store.listExecutions({ executionIds: ["zerodha:AB1234|1"] });
    expect(fills).toHaveLength(1);
    expect(fills[0]).toMatchObject({ brokerTradeId: "1" });
  });

  it("clears an account with its executions and imports", async () => {
    const { store } = setup();
    await store.commitImport({
      accountId: "AB1234",
      adapterId: "zerodha",
      fileName: "tradebook.csv",
      raw: "csv",
      totalRows: 1,
      errors: [],
      executions: [parsed({ brokerTradeId: "1" })],
    });

    await store.clearAccount("zerodha:AB1234");

    expect(await store.listExecutions()).toHaveLength(0);
    expect(await store.listImports()).toHaveLength(0);
    expect(await store.listAccounts()).toHaveLength(0);
  });
});
