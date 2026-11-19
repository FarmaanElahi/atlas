import { describe, expect, it } from "vitest";
import { type InsertResult, type JournalPersistence, JournalStore } from "./store";
import type { Trade, TradeInput } from "./trade";
import type {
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
  trades = new Map<string, Trade>();

  async readMeta(): Promise<JournalMeta | null> {
    return this.meta;
  }

  async writeMeta(meta: JournalMeta): Promise<void> {
    this.meta = meta;
  }

  async getJournal(id: string): Promise<Journal | null> {
    return this.journals.get(id) ?? null;
  }

  async listJournals(): Promise<Journal[]> {
    return [...this.journals.values()];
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

  async listTrades(journalId: string): Promise<Trade[]> {
    return [...this.trades.values()].filter((trade) => trade.journalId === journalId);
  }

  async getTrade(id: string): Promise<Trade | null> {
    return this.trades.get(id) ?? null;
  }

  async putTrade(trade: Trade): Promise<void> {
    this.trades.set(trade.id, trade);
  }

  async deleteTrade(id: string): Promise<void> {
    this.trades.delete(id);
  }
}

function input(partial: Partial<TradeInput> = {}): TradeInput {
  return {
    symbol: { exchange: "NSE", tradingSymbol: "RELIANCE" },
    direction: "long",
    fills: [
      { id: "f1", side: "buy", quantity: 10, price: 100, at: 1_000, fee: 0 },
      { id: "f2", side: "sell", quantity: 10, price: 110, at: 2_000, fee: 0 },
    ],
    notes: "",
    tags: [],
    stopLoss: null,
    target: null,
    ...partial,
  };
}

function setup(): { persistence: MemoryPersistence; store: JournalStore } {
  const persistence = new MemoryPersistence();
  return { persistence, store: new JournalStore(persistence, () => 1_700_000_000_000) };
}

describe("JournalStore trades", () => {
  it("creates a trade and derives its summary", async () => {
    const { store } = setup();

    const created = await store.createTrade(input());

    expect(created).toMatchObject({
      entryQuantity: 10,
      netPnl: 100,
      status: "win",
      avgEntryPrice: 100,
      avgExitPrice: 110,
    });

    const page = await store.listTrades();
    expect(page.total).toBe(1);
    expect(page.totals).toMatchObject({ count: 1, netPnl: 100, winRate: 100 });
  });

  it("updates a trade without changing its id or creation time", async () => {
    const { store } = setup();
    const created = await store.createTrade(input());

    const updated = await store.updateTrade(created.trade.id, {
      ...input(),
      notes: "moved the stop",
    });

    expect(updated.trade.id).toBe(created.trade.id);
    expect(updated.trade.createdAt).toBe(created.trade.createdAt);
    expect(updated.trade.notes).toBe("moved the stop");
  });

  it("deletes only the requested trade", async () => {
    const { store } = setup();
    const first = await store.createTrade(input());
    await store.createTrade(input({ symbol: { exchange: "NSE", tradingSymbol: "INFY" } }));

    await store.deleteTrade(first.trade.id);

    const page = await store.listTrades();
    expect(page.total).toBe(1);
    expect(page.trades[0]?.trade.symbol.tradingSymbol).toBe("INFY");
  });

  it("filters by symbol and sorts by net P&L", async () => {
    const { store } = setup();
    await store.createTrade(input());
    await store.createTrade(
      input({
        symbol: { exchange: "NSE", tradingSymbol: "INFY" },
        fills: [
          { id: "a", side: "buy", quantity: 10, price: 200, at: 3_000, fee: 0 },
          { id: "b", side: "sell", quantity: 10, price: 190, at: 4_000, fee: 0 },
        ],
      }),
    );

    const filtered = await store.listTrades({ symbol: "infy" });
    expect(filtered.total).toBe(1);
    expect(filtered.trades[0]?.netPnl).toBe(-100);

    const sorted = await store.listTrades({ sort: { field: "netPnl", descending: true } });
    expect(sorted.trades[0]?.netPnl).toBe(100);
  });

  it("keeps open trades in the list without inventing an unrealised figure", async () => {
    const { store } = setup();
    await store.createTrade(
      input({ fills: [{ id: "only", side: "buy", quantity: 10, price: 100, at: 1_000, fee: 0 }] }),
    );

    const page = await store.listTrades();
    expect(page.trades[0]?.status).toBe("open");
    expect(page.totals.winRate).toBe(0);
  });
});

describe("JournalStore imports", () => {
  it("still ingests executions without creating trades", async () => {
    const { store } = setup();
    const parsed: ParsedExecution = {
      broker: "zerodha",
      brokerTradeId: "1",
      orderId: "o1",
      symbol: { exchange: "NSE", tradingSymbol: "RELIANCE" },
      side: "buy",
      quantity: 10,
      price: 100,
      fee: 0,
      product: "unknown",
      executedAt: 1_000,
    };

    const result = await store.commitImport({
      accountId: "AB1234",
      adapterId: "zerodha",
      fileName: "tradebook.csv",
      raw: "csv",
      executions: [parsed],
      errors: [],
      totalRows: 1,
    });

    expect(result.inserted).toBe(1);
    expect((await store.listExecutions()).length).toBe(1);
    expect((await store.listTrades()).total).toBe(0);
  });
});

describe("JournalStore journals", () => {
  it("creates a journal and makes it active", async () => {
    const { store } = setup();
    await store.state(); // Default exists before the first create.

    const created = await store.createJournal("Swing book");
    const state = await store.state();

    expect(created.name).toBe("Swing book");
    expect(state.journal.id).toBe(created.id);
    expect(state.journals.map((journal) => journal.name).sort()).toEqual(["Default", "Swing book"]);
  });

  it("switches the active journal", async () => {
    const { store } = setup();
    const first = await store.state();
    const second = await store.createJournal("Scalps");

    await store.setActiveJournal(first.journal.id);

    const state = await store.state();
    expect(state.journal.id).toBe(first.journal.id);
    expect(state.journals.some((journal) => journal.id === second.id)).toBe(true);
  });

  it("rejects an empty journal name", async () => {
    const { store } = setup();
    await expect(store.createJournal("   ")).rejects.toThrow();
  });
});
