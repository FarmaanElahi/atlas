import { describe, expect, it } from "vitest";
import { type InsertResult, type JournalPersistence, JournalStore } from "./store";
import type {
  AnnotationMap,
  BrokerAccount,
  Execution,
  ImportRecord,
  Journal,
  JournalMeta,
  ParsedExecution,
} from "./types";

class MemoryPersistence implements JournalPersistence {
  meta: JournalMeta | null = null;
  journals = new Map<string, Journal>();
  accounts = new Map<string, BrokerAccount>();
  executions = new Map<string, Execution>();
  imports = new Map<string, ImportRecord>();
  raw = new Map<string, string>();
  annotations = new Map<string, string>();

  async readMeta(): Promise<JournalMeta | null> {
    return this.meta;
  }

  async writeMeta(meta: JournalMeta): Promise<void> {
    this.meta = meta;
  }

  async getJournal(id: string): Promise<Journal | null> {
    return this.journals.get(id) ?? null;
  }

  async putJournal(journal: Journal): Promise<void> {
    this.journals.set(journal.id, journal);
  }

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

    for (const key of [...this.annotations.keys()]) {
      if (key.startsWith(`${accountId}|`)) this.annotations.delete(key);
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
    if (accountId === undefined) return records;
    return records.filter((record) => record.accountId === accountId);
  }

  async listAnnotations(): Promise<AnnotationMap> {
    return Object.fromEntries(this.annotations);
  }

  async putAnnotation(tradeKey: string, notes: string): Promise<void> {
    this.annotations.set(tradeKey, notes);
  }
}

function executed(partial: Partial<ParsedExecution> & { brokerTradeId: string }): ParsedExecution {
  return {
    broker: "zerodha",
    orderId: `order-${partial.brokerTradeId}`,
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

function setup(): { persistence: MemoryPersistence; store: JournalStore } {
  const persistence = new MemoryPersistence();
  return { persistence, store: new JournalStore(persistence, () => 1_700_000_000_000) };
}

describe("JournalStore", () => {
  it("auto-creates a default journal with fifo", async () => {
    const { store } = setup();

    const state = await store.state();

    expect(state.journal).toMatchObject({ name: "Default", policy: "fifo" });
    expect(state.accounts).toEqual([]);
  });

  it("derives a trade from imported executions", async () => {
    const { store } = setup();

    const result = await store.commitImport({
      accountId: "AB1234",
      adapterId: "zerodha",
      fileName: "tradebook.csv",
      raw: "symbol,trade_date",
      totalRows: 2,
      errors: [],
      executions: [
        executed({ brokerTradeId: "1", side: "buy", quantity: 10, price: 100, executedAt: 1_000 }),
        executed({ brokerTradeId: "2", side: "sell", quantity: 10, price: 110, executedAt: 2_000 }),
      ],
    });

    expect(result).toMatchObject({ inserted: 2, duplicates: 0 });

    const page = await store.listTrades();

    expect(page.total).toBe(1);
    expect(page.trades[0]).toMatchObject({
      accountId: "zerodha:AB1234",
      status: "win",
      netPnl: 100,
    });
    expect(page.totals).toMatchObject({ count: 1, netPnl: 100, winRate: 100 });
  });

  it("treats an overlapping re-import as duplicates and never deletes", async () => {
    const { store } = setup();
    const input = {
      accountId: "AB1234",
      adapterId: "zerodha" as const,
      fileName: "tradebook.csv",
      raw: "symbol,trade_date",
      totalRows: 1,
      errors: [],
      executions: [executed({ brokerTradeId: "1" })],
    };

    await store.commitImport(input);
    const second = await store.commitImport(input);

    expect(second).toMatchObject({ inserted: 0, duplicates: 1 });
    expect(await store.listExecutions()).toHaveLength(1);
    expect(await store.listImports()).toHaveLength(2);
  });

  it("reports how many ids already exist", async () => {
    const { store } = setup();

    await store.commitImport({
      accountId: "AB1234",
      adapterId: "zerodha",
      fileName: "tradebook.csv",
      raw: "",
      totalRows: 1,
      errors: [],
      executions: [executed({ brokerTradeId: "1" })],
    });

    await expect(store.countExisting("zerodha:AB1234", ["1", "2"])).resolves.toBe(1);
  });

  it("unifies two accounts without matching across them", async () => {
    const { store } = setup();

    for (const accountId of ["AB1234", "CD5678"]) {
      await store.commitImport({
        accountId,
        adapterId: "zerodha",
        fileName: "tradebook.csv",
        raw: "",
        totalRows: 2,
        errors: [],
        executions: [
          executed({ brokerTradeId: `${accountId}-1`, side: "buy", price: 100, executedAt: 1_000 }),
          executed({
            brokerTradeId: `${accountId}-2`,
            side: "sell",
            price: 110,
            executedAt: 2_000,
          }),
        ],
      });
    }

    const page = await store.listTrades();

    expect(page.total).toBe(2);
    expect(page.totals.netPnl).toBe(200);

    const filtered = await store.listTrades({ accountIds: ["zerodha:CD5678"] });
    expect(filtered.total).toBe(1);
    expect(filtered.totals.netPnl).toBe(100);
  });

  it("re-derives when the matching policy changes", async () => {
    const { store } = setup();

    await store.commitImport({
      accountId: "AB1234",
      adapterId: "zerodha",
      fileName: "tradebook.csv",
      raw: "",
      totalRows: 3,
      errors: [],
      executions: [
        executed({ brokerTradeId: "1", side: "buy", quantity: 10, price: 100, executedAt: 1_000 }),
        executed({ brokerTradeId: "2", side: "buy", quantity: 10, price: 120, executedAt: 2_000 }),
        executed({ brokerTradeId: "3", side: "sell", quantity: 10, price: 130, executedAt: 3_000 }),
      ],
    });

    expect((await store.listTrades()).totals.netPnl).toBe(300);

    const journal = await store.setPolicy("lifo");
    expect(journal.policy).toBe("lifo");
    expect((await store.listTrades()).totals.netPnl).toBe(100);
  });

  it("clears an account and its derived trades", async () => {
    const { persistence, store } = setup();

    await store.commitImport({
      accountId: "AB1234",
      adapterId: "zerodha",
      fileName: "tradebook.csv",
      raw: "symbol,trade_date",
      totalRows: 1,
      errors: [],
      executions: [executed({ brokerTradeId: "1" })],
    });

    await store.setAnnotation("zerodha:AB1234|NSE:RELIANCE|long|1000", "note");
    await store.clearAccount("zerodha:AB1234");

    expect(await store.listTrades()).toMatchObject({ total: 0 });
    expect(await store.listAnnotations()).toEqual({});
    expect(persistence.accounts.size).toBe(0);
    expect(persistence.raw.size).toBe(0);
  });

  it("round-trips annotations", async () => {
    const { store } = setup();

    await store.setAnnotation("key", "entry after the gap");

    expect(await store.listAnnotations()).toEqual({ key: "entry after the gap" });
  });
});
