import type { CapitalEntry } from "./capital";
import type { StorageApi } from "../storage/storage";
import type { LedgerPersistence } from "./ledger";
import type { TradeOverrideRecord } from "./projection";
import type { Trade } from "./trade";
import type { Journal, JournalMeta } from "./types";

export const JOURNAL_LEDGER_KEY = "atlas.journal.v2.ledger";
const LEDGER_VERSION = 4;

interface LedgerRecord {
  version: number;
  meta: JournalMeta;
  journals: Journal[];
  trades: Trade[];
  overrides: TradeOverrideRecord[];
  capital: CapitalEntry[];
}

function emptyRecord(): LedgerRecord {
  return {
    version: LEDGER_VERSION,
    meta: { activeJournalId: "", datasetVersion: 0 },
    journals: [],
    trades: [],
    overrides: [],
    capital: [],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseRecord(raw: unknown): LedgerRecord {
  if (!isRecord(raw)) return emptyRecord();

  const journals = Array.isArray(raw.journals) ? (raw.journals as Journal[]) : [];
  const trades = Array.isArray(raw.trades) ? (raw.trades as Trade[]) : [];
  const overrides = Array.isArray(raw.overrides) ? (raw.overrides as TradeOverrideRecord[]) : [];
  const capital = Array.isArray(raw.capital)
    ? (raw.capital as CapitalEntry[]).map((entry) => ({
        ...entry,
        accountId: (entry as { accountId?: string | null }).accountId ?? null,
      }))
    : [];
  const meta = isRecord(raw.meta)
    ? {
        activeJournalId:
          typeof raw.meta.activeJournalId === "string" ? raw.meta.activeJournalId : "",
        datasetVersion: typeof raw.meta.datasetVersion === "number" ? raw.meta.datasetVersion : 0,
      }
    : { activeJournalId: "", datasetVersion: 0 };

  return { version: LEDGER_VERSION, meta, journals, trades, overrides, capital };
}

/**
 * The ledger in `chrome.storage.local`, one key, one value.
 *
 * A single key gives atomic writes for free: a save either lands whole or not
 * at all. Reads and writes are serialised through one queue so a
 * read-modify-write cannot interleave with another.
 */
export class StorageJournalPersistence implements LedgerPersistence {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly storage: StorageApi) {}

  readMeta(): Promise<JournalMeta | null> {
    return this.read((record) => record.meta);
  }

  async writeMeta(meta: JournalMeta): Promise<void> {
    await this.mutate((record) => {
      record.meta = meta;
    });
  }

  getJournal(id: string): Promise<Journal | null> {
    return this.read((record) => record.journals.find((journal) => journal.id === id) ?? null);
  }

  listJournals(): Promise<Journal[]> {
    return this.read((record) => [...record.journals]);
  }

  async putJournal(journal: Journal): Promise<void> {
    await this.mutate((record) => {
      const index = record.journals.findIndex((item) => item.id === journal.id);
      if (index === -1) record.journals.push(journal);
      else record.journals[index] = journal;
    });
  }

  listTrades(journalId: string): Promise<Trade[]> {
    return this.read((record) => record.trades.filter((trade) => trade.journalId === journalId));
  }

  getTrade(id: string): Promise<Trade | null> {
    return this.read((record) => record.trades.find((trade) => trade.id === id) ?? null);
  }

  async putTrade(trade: Trade): Promise<void> {
    await this.mutate((record) => {
      const index = record.trades.findIndex((item) => item.id === trade.id);
      if (index === -1) record.trades.push(trade);
      else record.trades[index] = trade;
    });
  }

  async deleteTrade(id: string): Promise<void> {
    await this.mutate((record) => {
      record.trades = record.trades.filter((trade) => trade.id !== id);
    });
  }

  listOverrides(journalId: string): Promise<TradeOverrideRecord[]> {
    return this.read((record) => record.overrides.filter((item) => item.journalId === journalId));
  }

  async putOverride(override: TradeOverrideRecord): Promise<void> {
    await this.mutate((record) => {
      const index = record.overrides.findIndex((item) => item.id === override.id);
      if (index === -1) record.overrides.push(override);
      else record.overrides[index] = override;
    });
  }

  async deleteOverride(id: string): Promise<void> {
    await this.mutate((record) => {
      record.overrides = record.overrides.filter((item) => item.id !== id);
    });
  }

  listCapital(journalId: string): Promise<CapitalEntry[]> {
    return this.read((record) =>
      record.capital
        .filter((entry) => entry.journalId === journalId)
        .sort((a, b) => a.at - b.at || a.createdAt - b.createdAt),
    );
  }

  async putCapital(entry: CapitalEntry): Promise<void> {
    await this.mutate((record) => {
      const index = record.capital.findIndex((item) => item.id === entry.id);
      if (index === -1) record.capital.push(entry);
      else record.capital[index] = entry;
    });
  }

  async deleteCapital(id: string): Promise<void> {
    await this.mutate((record) => {
      record.capital = record.capital.filter((item) => item.id !== id);
    });
  }

  private enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const run = this.queue.then(operation);
    this.queue = run.catch(() => undefined);
    return run;
  }

  private read<T>(select: (record: LedgerRecord) => T): Promise<T> {
    return this.enqueue(async () => {
      const raw = await this.storage.get<unknown>(JOURNAL_LEDGER_KEY);
      return select(parseRecord(raw));
    });
  }

  private mutate(change: (record: LedgerRecord) => void): Promise<void> {
    return this.enqueue(async () => {
      const raw = await this.storage.get<unknown>(JOURNAL_LEDGER_KEY);
      const record = parseRecord(raw);
      change(record);
      record.meta = { ...record.meta, datasetVersion: record.meta.datasetVersion + 1 };
      await this.storage.set(JOURNAL_LEDGER_KEY, record);
    });
  }
}
