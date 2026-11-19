import { describe, expect, it } from "vitest";
import { type LedgerPersistence, LedgerStore } from "./ledger";
import type { Trade, TradeInput } from "./trade";
import type { Journal, JournalMeta } from "./types";

class MemoryLedger implements LedgerPersistence {
  meta: JournalMeta | null = null;
  journals = new Map<string, Journal>();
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

function setup(): { persistence: MemoryLedger; store: LedgerStore } {
  const persistence = new MemoryLedger();
  return { persistence, store: new LedgerStore(persistence, () => 1_700_000_000_000) };
}

describe("LedgerStore journals", () => {
  it("creates a default journal on first use", async () => {
    const { store } = setup();
    const state = await store.state();
    expect(state.journal.name).toBe("Default");
    expect(state.journals).toHaveLength(1);
  });

  it("creates a journal and makes it active", async () => {
    const { store } = setup();
    await store.state();

    const created = await store.createJournal("Swing book");
    const state = await store.state();

    expect(state.journal.id).toBe(created.id);
    expect(state.journals.map((journal) => journal.name).sort()).toEqual(["Default", "Swing book"]);
  });

  it("switches the active journal", async () => {
    const { store } = setup();
    const first = await store.state();
    await store.createJournal("Scalps");

    await store.setActiveJournal(first.journal.id);

    expect((await store.state()).journal.id).toBe(first.journal.id);
  });

  it("rejects an empty name", async () => {
    const { store } = setup();
    await expect(store.createJournal("  ")).rejects.toThrow();
  });
});

describe("LedgerStore trades", () => {
  it("creates a trade and derives its summary", async () => {
    const { store } = setup();
    const created = await store.createTrade(input());

    expect(created).toMatchObject({ entryQuantity: 10, netPnl: 100, status: "win" });
    expect((await store.listTrades()).total).toBe(1);
  });

  it("updates without changing the id", async () => {
    const { store } = setup();
    const created = await store.createTrade(input());
    const updated = await store.updateTrade(created.trade.id, { ...input(), notes: "moved" });

    expect(updated.trade.id).toBe(created.trade.id);
    expect(updated.trade.notes).toBe("moved");
  });

  it("deletes a trade", async () => {
    const { store } = setup();
    const created = await store.createTrade(input());
    await store.deleteTrade(created.trade.id);
    expect((await store.listTrades()).total).toBe(0);
  });

  it("filters and sorts", async () => {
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

  it("keeps an open trade out of the win rate", async () => {
    const { store } = setup();
    await store.createTrade(
      input({ fills: [{ id: "only", side: "buy", quantity: 10, price: 100, at: 1_000, fee: 0 }] }),
    );

    const page = await store.listTrades();
    expect(page.trades[0]?.status).toBe("open");
    expect(page.totals.winRate).toBe(0);
  });
});
