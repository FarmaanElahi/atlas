import { describe, expect, it } from "vitest";
import type { StorageApi } from "../storage/storage";
import { JournalApi } from "./journal";
import type { ParsedExecution } from "./types";

class MemoryStorage {
  readonly values = new Map<string, unknown>();

  async get<T>(key: string): Promise<T | null> {
    return (this.values.get(key) as T | undefined) ?? null;
  }

  async set<T>(key: string, value: T): Promise<void> {
    this.values.set(key, value);
  }

  async remove(key: string): Promise<void> {
    this.values.delete(key);
  }

  subscribe(): () => void {
    return () => {};
  }

  dispose(): void {}
}

function setup(): { storage: MemoryStorage; api: JournalApi } {
  const storage = new MemoryStorage();
  return { storage, api: new JournalApi(storage as unknown as StorageApi) };
}

function execution(id: string): ParsedExecution {
  return {
    broker: "zerodha",
    brokerTradeId: id,
    orderId: `order-${id}`,
    symbol: { exchange: "NSE", tradingSymbol: "RELIANCE" },
    side: "buy",
    quantity: 10,
    price: 100,
    fee: 0,
    product: "unknown",
    executedAt: 1_700_000_000_000,
  };
}

describe("JournalApi accounts", () => {
  it("creates an account in the active journal and returns it in state", async () => {
    const { api } = setup();
    const before = await api.state();
    const account = await api.addAccount({
      broker: "zerodha",
      accountId: "AB1234",
      label: "Zerodha main",
    });
    const after = await api.state();

    expect(account.journalId).toBe(before.journal.id);
    expect(after.accounts).toEqual([account]);
  });

  it("keeps the same broker client id separate between journals", async () => {
    const { api } = setup();
    const first = await api.state();
    const firstAccount = await api.addAccount({
      broker: "zerodha",
      accountId: "AB1234",
      label: "First",
    });

    await api.createJournal("Second");
    const secondAccount = await api.addAccount({
      broker: "zerodha",
      accountId: "AB1234",
      label: "Second",
    });
    const second = await api.state();

    expect(second.journal.id).not.toBe(first.journal.id);
    expect(secondAccount.id).not.toBe(firstAccount.id);
    expect(second.accounts.map((account) => account.id)).toEqual([secondAccount.id]);

    await api.setActiveJournal(first.journal.id);
    expect((await api.state()).accounts.map((account) => account.id)).toEqual([firstAccount.id]);
  });

  it("does not leak executions or trades into another journal", async () => {
    const { api } = setup();
    const first = await api.state();
    const account = await api.addAccount({
      broker: "zerodha",
      accountId: "AB1234",
      label: "First",
    });

    await api.commitImport({
      accountId: account.id,
      fileName: "tradebook.csv",
      raw: "",
      totalRows: 1,
      errors: [],
      executions: [execution("1")],
    });

    expect(await api.listExecutions()).toHaveLength(1);
    expect(await api.listTrades()).toMatchObject({ total: 1 });

    await api.createJournal("Second");
    expect(await api.listExecutions()).toHaveLength(0);
    expect(await api.listTrades()).toMatchObject({ total: 0 });

    await api.setActiveJournal(first.journal.id);
    expect(await api.listExecutions()).toHaveLength(1);
    expect(await api.listTrades()).toMatchObject({ total: 1 });
  });
});

describe("JournalApi capital accounts", () => {
  it("requires a capital entry account from the active journal", async () => {
    const { api } = setup();
    const account = await api.addAccount({
      broker: "zerodha",
      accountId: "AB1234",
      label: "Zerodha",
    });

    await expect(
      api.addCapital({
        eventType: "initial_balance",
        amount: 100_000,
        at: 1_700_000_000_000,
        notes: "",
        accountId: "another-account",
      }),
    ).rejects.toThrow(/belongs to this journal/);

    await expect(
      api.addCapital({
        eventType: "initial_balance",
        amount: 100_000,
        at: 1_700_000_000_000,
        notes: "",
        accountId: account.id,
      }),
    ).resolves.toMatchObject({ accountId: account.id });
  });

  it("refuses to remove an account that has capital history", async () => {
    const { api } = setup();
    const account = await api.addAccount({
      broker: "zerodha",
      accountId: "AB1234",
      label: "Zerodha",
    });
    await api.addCapital({
      eventType: "initial_balance",
      amount: 100_000,
      at: 1_700_000_000_000,
      notes: "",
      accountId: account.id,
    });

    await expect(api.deleteAccount(account.id)).rejects.toThrow(/capital entries/);
    expect(await api.listAccounts()).toHaveLength(1);
  });

  it("removes an account after its capital entries are deleted", async () => {
    const { api } = setup();
    const account = await api.addAccount({
      broker: "zerodha",
      accountId: "AB1234",
      label: "Zerodha",
    });
    const entry = await api.addCapital({
      eventType: "initial_balance",
      amount: 100_000,
      at: 1_700_000_000_000,
      notes: "",
      accountId: account.id,
    });

    await api.deleteCapital(entry.id);
    await api.deleteAccount(account.id);

    expect(await api.listAccounts()).toHaveLength(0);
  });
});
