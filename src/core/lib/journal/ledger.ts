import { summarizeTrade, totalsOf } from "./trade";
import type { TradeOverrideRecord } from "./projection";
import type { CapitalEntry, CapitalInput } from "./capital";
import type {
  Trade,
  TradeInput,
  TradeListQuery,
  TradePage,
  TradeSortField,
  TradeSummary,
} from "./trade";
import type { Journal, JournalMeta, MatchingPolicy } from "./types";

/** The journal and trade half of the store; executions stay in the worker. */
export interface LedgerPersistence {
  readMeta(): Promise<JournalMeta | null>;
  writeMeta(meta: JournalMeta): Promise<void>;

  getJournal(id: string): Promise<Journal | null>;
  listJournals(): Promise<Journal[]>;
  putJournal(journal: Journal): Promise<void>;

  listTrades(journalId: string): Promise<Trade[]>;
  getTrade(id: string): Promise<Trade | null>;
  putTrade(trade: Trade): Promise<void>;
  deleteTrade(id: string): Promise<void>;

  listOverrides(journalId: string): Promise<TradeOverrideRecord[]>;
  putOverride(override: TradeOverrideRecord): Promise<void>;
  deleteOverride(id: string): Promise<void>;

  listCapital(journalId: string): Promise<CapitalEntry[]>;
  putCapital(entry: CapitalEntry): Promise<void>;
  deleteCapital(id: string): Promise<void>;
}

export interface LedgerState {
  journal: Journal;
  journals: Journal[];
}

let idSequence = 0;

function nextId(prefix: string, at: number): string {
  idSequence += 1;
  return `${prefix}-${at}-${idSequence}`;
}

function sortValue(summary: TradeSummary, field: TradeSortField): number | string {
  switch (field) {
    case "openedAt":
      return summary.openedAt;
    case "symbol":
      return summary.trade.symbol.tradingSymbol;
    case "direction":
      return summary.trade.direction;
    case "netPnl":
      return summary.netPnl;
    case "returnPct":
      return summary.returnPct;
    case "durationMs":
      return summary.durationMs ?? Number.MAX_SAFE_INTEGER;
  }
}

function compareTrades(a: TradeSummary, b: TradeSummary, field: TradeSortField): number {
  const left = sortValue(a, field);
  const right = sortValue(b, field);
  if (typeof left === "number" && typeof right === "number") return left - right;
  return String(left).localeCompare(String(right));
}

/**
 * Journals and trades. Trades are stored as the trader wrote them; every
 * summary field is derived on read.
 */
export class LedgerStore {
  constructor(
    private readonly persistence: LedgerPersistence,
    private readonly now: () => number = () => Date.now(),
  ) {}

  async state(): Promise<LedgerState> {
    const { journal } = await this.ensureJournal();
    return { journal, journals: await this.persistence.listJournals() };
  }

  async createJournal(name: string): Promise<Journal> {
    const trimmed = name.trim();
    if (trimmed === "") throw new Error("A journal name is required");

    const journal: Journal = {
      id: nextId("journal", this.now()),
      name: trimmed,
      createdAt: this.now(),
      policy: "fifo",
    };

    await this.persistence.putJournal(journal);
    const meta = await this.readMeta();
    await this.persistence.writeMeta({
      activeJournalId: journal.id,
      datasetVersion: meta.datasetVersion + 1,
    });

    return journal;
  }

  async setPolicy(policy: MatchingPolicy): Promise<Journal> {
    const { journal } = await this.ensureJournal();
    if (journal.policy === policy) return journal;

    const updated: Journal = { ...journal, policy };
    await this.persistence.putJournal(updated);
    return updated;
  }

  async setActiveJournal(id: string): Promise<void> {
    const journal = await this.persistence.getJournal(id);
    if (!journal) throw new Error("That journal no longer exists.");

    const meta = await this.readMeta();
    await this.persistence.writeMeta({
      activeJournalId: journal.id,
      datasetVersion: meta.datasetVersion + 1,
    });
  }

  async listTrades(query: TradeListQuery = {}): Promise<TradePage> {
    const { journal } = await this.ensureJournal();
    const stored = await this.persistence.listTrades(journal.id);
    const needle = query.symbol?.trim().toLowerCase() ?? "";

    const filtered = stored.filter((trade) => {
      if (query.direction && trade.direction !== query.direction) return false;
      if (query.tag && !trade.tags.includes(query.tag)) return false;
      if (needle && !trade.symbol.tradingSymbol.toLowerCase().includes(needle)) return false;
      return true;
    });

    const summaries = filtered.map((trade) => summarizeTrade(trade));
    const withStatus = query.status
      ? summaries.filter((summary) => summary.status === query.status)
      : summaries;

    const field = query.sort?.field ?? "openedAt";
    const descending = query.sort?.descending ?? true;
    const sorted = [...withStatus].sort((a, b) => {
      const order = compareTrades(a, b, field);
      return descending ? -order : order;
    });

    const offset = Math.max(0, query.offset ?? 0);
    const limit = query.limit === undefined ? sorted.length : Math.max(0, query.limit);

    return {
      trades: sorted.slice(offset, offset + limit),
      totals: totalsOf(withStatus),
      total: sorted.length,
    };
  }

  listOverrides(journalId: string): Promise<TradeOverrideRecord[]> {
    return this.persistence.listOverrides(journalId);
  }

  async putOverride(override: TradeOverrideRecord): Promise<void> {
    await this.persistence.putOverride(override);
  }

  async deleteOverride(id: string): Promise<void> {
    await this.persistence.deleteOverride(id);
  }

  async listCapital(): Promise<CapitalEntry[]> {
    const { journal } = await this.ensureJournal();
    return this.persistence.listCapital(journal.id);
  }

  /**
   * Records one capital event. The starting balance must be the first event:
   * a second one would silently reset NAV and erase the return history.
   */
  async addCapital(input: CapitalInput): Promise<CapitalEntry> {
    const { journal } = await this.ensureJournal();
    const eventType = input.eventType;

    if (!Number.isFinite(input.amount)) throw new Error("Enter a valid amount.");
    if (!Number.isFinite(input.at)) throw new Error("Enter a valid date.");
    if (input.accountId.trim() === "") throw new Error("Choose an account for this entry.");

    if (eventType === "carried_forward_pnl") {
      if (input.amount === 0) throw new Error("Carried-forward P&L cannot be zero.");
    } else if (input.amount <= 0) {
      throw new Error("Enter an amount greater than zero.");
    }

    const existing = await this.persistence.listCapital(journal.id);
    const initial = existing.find((entry) => entry.eventType === "initial_balance");

    if (eventType === "initial_balance" && existing.length > 0) {
      throw new Error("Starting capital is already recorded. Delete it first to replace it.");
    }
    if (eventType !== "initial_balance" && initial && input.at < initial.at) {
      throw new Error("That date is before the starting balance.");
    }

    const at = Math.round(input.at);
    const entry: CapitalEntry = {
      id: nextId("capital", at),
      journalId: journal.id,
      accountId: input.accountId,
      eventType,
      amount: eventType === "carried_forward_pnl" ? input.amount : Math.abs(input.amount),
      at,
      notes: input.notes.trim(),
      createdAt: this.now(),
    };

    await this.persistence.putCapital(entry);
    return entry;
  }

  async deleteCapital(id: string): Promise<void> {
    await this.persistence.deleteCapital(id);
  }

  async listManualTrades(): Promise<Trade[]> {
    const { journal } = await this.ensureJournal();
    return this.persistence.listTrades(journal.id);
  }

  async getTrade(id: string): Promise<TradeSummary | null> {
    const trade = await this.persistence.getTrade(id);
    return trade ? summarizeTrade(trade) : null;
  }

  async createTrade(input: TradeInput): Promise<TradeSummary> {
    const { journal } = await this.ensureJournal();
    const at = this.now();

    const trade: Trade = {
      ...normalize(input),
      source: "manual",
      accountId: null,
      id: nextId("trade", at),
      journalId: journal.id,
      createdAt: at,
      updatedAt: at,
    };

    await this.persistence.putTrade(trade);
    return summarizeTrade(trade);
  }

  async updateTrade(id: string, input: TradeInput): Promise<TradeSummary> {
    const existing = await this.persistence.getTrade(id);
    if (!existing) throw new Error("That trade no longer exists.");

    const trade: Trade = {
      ...normalize(input),
      source: existing.source,
      accountId: existing.accountId,
      id: existing.id,
      journalId: existing.journalId,
      createdAt: existing.createdAt,
      updatedAt: this.now(),
    };

    await this.persistence.putTrade(trade);
    return summarizeTrade(trade);
  }

  async deleteTrade(id: string): Promise<void> {
    await this.persistence.deleteTrade(id);
  }

  /** Writes imported trades, skipping ids that already exist (idempotent). */
  async addTrades(trades: Trade[]): Promise<{ created: number; skipped: number }> {
    let created = 0;
    let skipped = 0;

    for (const trade of trades) {
      if (await this.persistence.getTrade(trade.id)) {
        skipped += 1;
        continue;
      }
      await this.persistence.putTrade(trade);
      created += 1;
    }

    return { created, skipped };
  }

  /**
   * Combines trades that describe the same position. Refuses anything that is
   * not the same account, symbol, and direction, which would produce a trade no
   * broker could report.
   */
  async mergeTrades(ids: string[]): Promise<TradeSummary> {
    if (ids.length < 2) throw new Error("Select at least two trades to merge.");

    const trades: Trade[] = [];
    for (const id of ids) {
      const trade = await this.persistence.getTrade(id);
      if (!trade) throw new Error("One of those trades no longer exists.");
      trades.push(trade);
    }

    const [first] = trades;
    if (!first) throw new Error("Select at least two trades to merge.");

    const samePosition = trades.every(
      (trade) =>
        trade.symbol.exchange === first.symbol.exchange &&
        trade.symbol.tradingSymbol === first.symbol.tradingSymbol &&
        trade.accountId === first.accountId &&
        trade.direction === first.direction,
    );
    if (!samePosition) {
      throw new Error("Merged trades must share account, symbol, and direction.");
    }

    const fills = trades.flatMap((trade) => trade.fills).sort((a, b) => a.at - b.at);
    const merged: Trade = {
      id: nextId("trade", this.now()),
      journalId: first.journalId,
      accountId: first.accountId,
      source: trades.every((trade) => trade.source === "imported") ? "imported" : "manual",
      symbol: first.symbol,
      direction: first.direction,
      fills,
      notes: trades
        .map((trade) => trade.notes)
        .filter((note) => note !== "")
        .join("\n"),
      tags: [...new Set(trades.flatMap((trade) => trade.tags))],
      stopLoss: first.stopLoss,
      target: first.target,
      createdAt: Math.min(...trades.map((trade) => trade.createdAt)),
      updatedAt: this.now(),
    };

    for (const trade of trades) await this.persistence.deleteTrade(trade.id);
    await this.persistence.putTrade(merged);
    return summarizeTrade(merged);
  }

  /**
   * Splits one trade. The returned pair is `[selected, remainder]`, where
   * `fillIds` names the fills that move into the first trade.
   */
  async splitTrade(id: string, fillIds: string[]): Promise<[TradeSummary, TradeSummary]> {
    const trade = await this.persistence.getTrade(id);
    if (!trade) throw new Error("That trade no longer exists.");

    const selected = new Set(fillIds);
    const moved = trade.fills.filter((fill) => selected.has(fill.id));
    const kept = trade.fills.filter((fill) => !selected.has(fill.id));

    if (moved.length === 0 || kept.length === 0) {
      throw new Error("A split needs fills on both sides.");
    }

    const at = this.now();
    const make = (fills: Trade["fills"], suffix: string): Trade => ({
      ...trade,
      id: nextId(`trade${suffix}`, at),
      fills,
      createdAt: at,
      updatedAt: at,
    });

    const first = make(moved, "-a");
    const second = make(kept, "-b");

    await this.persistence.deleteTrade(trade.id);
    await this.persistence.putTrade(first);
    await this.persistence.putTrade(second);

    return [summarizeTrade(first), summarizeTrade(second)];
  }

  private async ensureJournal(): Promise<{ journal: Journal; meta: JournalMeta }> {
    const meta = await this.readMeta();

    if (meta.activeJournalId !== "") {
      const journal = await this.persistence.getJournal(meta.activeJournalId);
      if (journal) return { journal, meta };
    }

    const journal: Journal = {
      id: nextId("journal", this.now()),
      name: "Default",
      createdAt: this.now(),
      policy: "fifo",
    };

    await this.persistence.putJournal(journal);
    const next: JournalMeta = { activeJournalId: journal.id, datasetVersion: meta.datasetVersion };
    await this.persistence.writeMeta(next);
    return { journal, meta: next };
  }

  private async readMeta(): Promise<JournalMeta> {
    const meta = await this.persistence.readMeta();
    return meta ?? { activeJournalId: "", datasetVersion: 0 };
  }
}

function normalize(
  input: TradeInput,
): Omit<Trade, "id" | "journalId" | "createdAt" | "updatedAt" | "source" | "accountId"> {
  return {
    symbol: {
      exchange: input.symbol.exchange.trim().toUpperCase(),
      tradingSymbol: input.symbol.tradingSymbol.trim().toUpperCase(),
    },
    direction: input.direction,
    fills: input.fills.map((fill) => ({
      id: fill.id,
      side: fill.side,
      quantity: fill.quantity,
      price: fill.price,
      at: fill.at,
      fee: Number.isFinite(fill.fee) ? fill.fee : 0,
      executionIds: [...fill.executionIds],
    })),
    notes: input.notes.trim(),
    tags: input.tags.map((tag) => tag.trim()).filter((tag) => tag !== ""),
    stopLoss: input.stopLoss,
    target: input.target,
  };
}
