import { summarizeTrade, totalsOf } from "./trade";
import type {
  Trade,
  TradeInput,
  TradeListQuery,
  TradePage,
  TradeSortField,
  TradeSummary,
} from "./trade";
import type { Journal, JournalMeta } from "./types";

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
    };

    await this.persistence.putJournal(journal);
    const meta = await this.readMeta();
    await this.persistence.writeMeta({
      activeJournalId: journal.id,
      datasetVersion: meta.datasetVersion + 1,
    });

    return journal;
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

  async getTrade(id: string): Promise<TradeSummary | null> {
    const trade = await this.persistence.getTrade(id);
    return trade ? summarizeTrade(trade) : null;
  }

  async createTrade(input: TradeInput): Promise<TradeSummary> {
    const { journal } = await this.ensureJournal();
    const at = this.now();

    const trade: Trade = {
      ...normalize(input),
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

function normalize(input: TradeInput): Omit<Trade, "id" | "journalId" | "createdAt" | "updatedAt"> {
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
    })),
    notes: input.notes.trim(),
    tags: input.tags.map((tag) => tag.trim()).filter((tag) => tag !== ""),
    stopLoss: input.stopLoss,
    target: input.target,
  };
}
