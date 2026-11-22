import { describe, expect, it } from "vitest";
import { type LedgerPersistence, LedgerStore } from "./ledger";
import type { CapitalEntry } from "./capital";
import type { Trade, TradeInput } from "./trade";
import type { TradeOverrideRecord } from "./projection";
import type { Journal, JournalMeta } from "./types";

class MemoryLedger implements LedgerPersistence {
  meta: JournalMeta | null = null;
  journals = new Map<string, Journal>();
  trades = new Map<string, Trade>();
  overrides = new Map<string, TradeOverrideRecord>();
  capital = new Map<string, CapitalEntry>();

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
  async listOverrides(journalId: string): Promise<TradeOverrideRecord[]> {
    return [...this.overrides.values()].filter((item) => item.journalId === journalId);
  }
  async putOverride(override: TradeOverrideRecord): Promise<void> {
    this.overrides.set(override.id, override);
  }
  async deleteOverride(id: string): Promise<void> {
    this.overrides.delete(id);
  }

  async listCapital(journalId: string): Promise<CapitalEntry[]> {
    return [...this.capital.values()].filter((entry) => entry.journalId === journalId);
  }

  async putCapital(entry: CapitalEntry): Promise<void> {
    this.capital.set(entry.id, entry);
  }

  async deleteCapital(id: string): Promise<void> {
    this.capital.delete(id);
  }
}

function input(partial: Partial<TradeInput> = {}): TradeInput {
  return {
    symbol: { exchange: "NSE", tradingSymbol: "RELIANCE" },
    direction: "long",
    fills: [
      { id: "f1", side: "buy", quantity: 10, price: 100, at: 1_000, fee: 0, executionIds: [] },
      { id: "f2", side: "sell", quantity: 10, price: 110, at: 2_000, fee: 0, executionIds: [] },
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
          { id: "a", side: "buy", quantity: 10, price: 200, at: 3_000, fee: 0, executionIds: [] },
          { id: "b", side: "sell", quantity: 10, price: 190, at: 4_000, fee: 0, executionIds: [] },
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
      input({
        fills: [
          {
            id: "only",
            side: "buy",
            quantity: 10,
            price: 100,
            at: 1_000,
            fee: 0,
            executionIds: [],
          },
        ],
      }),
    );

    const page = await store.listTrades();
    expect(page.trades[0]?.status).toBe("open");
    expect(page.totals.winRate).toBe(0);
  });
});

describe("LedgerStore merge and split", () => {
  it("merges two trades of the same position", async () => {
    const { store } = setup();
    const first = await store.createTrade(input());
    const second = await store.createTrade(
      input({
        fills: [
          { id: "g1", side: "buy", quantity: 5, price: 100, at: 5_000, fee: 0, executionIds: [] },
          { id: "g2", side: "sell", quantity: 5, price: 120, at: 6_000, fee: 0, executionIds: [] },
        ],
      }),
    );

    const merged = await store.mergeTrades([first.trade.id, second.trade.id]);

    expect(merged.entryQuantity).toBe(15);
    expect(merged.trade.fills).toHaveLength(4);
    expect((await store.listTrades()).total).toBe(1);
  });

  it("refuses to merge different symbols", async () => {
    const { store } = setup();
    const first = await store.createTrade(input());
    const second = await store.createTrade(
      input({ symbol: { exchange: "NSE", tradingSymbol: "INFY" } }),
    );

    await expect(store.mergeTrades([first.trade.id, second.trade.id])).rejects.toThrow();
  });

  it("splits one trade into two by fills", async () => {
    const { store } = setup();
    const created = await store.createTrade(
      input({
        fills: [
          { id: "h1", side: "buy", quantity: 10, price: 100, at: 1_000, fee: 0, executionIds: [] },
          { id: "h2", side: "sell", quantity: 4, price: 110, at: 2_000, fee: 0, executionIds: [] },
          { id: "h3", side: "sell", quantity: 6, price: 120, at: 3_000, fee: 0, executionIds: [] },
        ],
      }),
    );

    const [kept, moved] = await store.splitTrade(created.trade.id, ["h1", "h2"]);

    expect(kept.trade.fills).toHaveLength(2);
    expect(moved.trade.fills).toHaveLength(1);
    expect((await store.listTrades()).total).toBe(2);
  });

  it("refuses a split that leaves one side empty", async () => {
    const { store } = setup();
    const created = await store.createTrade(input());
    const all = created.trade.fills.map((fill) => fill.id);

    await expect(store.splitTrade(created.trade.id, all)).rejects.toThrow();
  });
});

describe("LedgerStore capital", () => {
  it("records a starting balance and then deposits", async () => {
    const { store } = setup();

    const initial = await store.addCapital({
      accountId: "account-1",
      eventType: "initial_balance",
      amount: 500_000,
      at: 1_000,
      notes: " Opening ",
    });
    await store.addCapital({
      accountId: "account-1",
      eventType: "deposit",
      amount: 100_000,
      at: 2_000,
      notes: "",
    });

    const entries = await store.listCapital();

    expect(initial.notes).toBe("Opening");
    expect(entries.map((entry) => entry.eventType)).toEqual(["initial_balance", "deposit"]);
  });

  it("refuses a second starting balance", async () => {
    const { store } = setup();
    await store.addCapital({
      accountId: "account-1",
      eventType: "initial_balance",
      amount: 500_000,
      at: 1_000,
      notes: "",
    });

    await expect(
      store.addCapital({
        accountId: "account-1",
        eventType: "initial_balance",
        amount: 900_000,
        at: 2_000,
        notes: "",
      }),
    ).rejects.toThrow(/already recorded/);
  });

  it("keeps capital events on or after the starting balance", async () => {
    const { store } = setup();
    await store.addCapital({
      accountId: "account-1",
      eventType: "initial_balance",
      amount: 500_000,
      at: 2_000,
      notes: "",
    });

    await expect(
      store.addCapital({
        accountId: "account-1",
        eventType: "deposit",
        amount: 100_000,
        at: 1_000,
        notes: "",
      }),
    ).rejects.toThrow(/before the starting balance/);
  });

  it("rejects a zero carried-forward amount and non-positive cash events", async () => {
    const { store } = setup();

    await expect(
      store.addCapital({
        accountId: "account-1",
        eventType: "deposit",
        amount: 0,
        at: 1_000,
        notes: "",
      }),
    ).rejects.toThrow();
    await expect(
      store.addCapital({
        accountId: "account-1",
        eventType: "carried_forward_pnl",
        amount: 0,
        at: 1_000,
        notes: "",
      }),
    ).rejects.toThrow();
  });

  it("requires an account for every capital entry", async () => {
    const { store } = setup();

    await expect(
      store.addCapital({
        accountId: "",
        eventType: "initial_balance",
        amount: 500_000,
        at: 1_000,
        notes: "",
      }),
    ).rejects.toThrow(/Choose an account/);
  });
});
