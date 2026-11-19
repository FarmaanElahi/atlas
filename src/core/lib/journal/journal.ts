import type { StorageApi } from "../storage/storage";
import { LedgerStore } from "./ledger";
import { ExecutionStore } from "./store";
import { StorageExecutionPersistence } from "./storage-executions";
import { StorageJournalPersistence } from "./storage-persistence";
import { projectTrades } from "./projection";
import { summarizeTrade, totalsOf } from "./trade";
import type { TradeSortField } from "./trade";
import { getAdapter } from "./adapters";
import type {
  BrokerAccount,
  BrokerId,
  CommitImportInput,
  Execution,
  ExecutionQuery,
  ImportRecord,
  ImportResult,
  Journal,
  MatchingPolicy,
  ParseResult,
} from "./types";
import type { TradeInput, TradeListQuery, TradePage, TradeSummary } from "./trade";
import type { LedgerState } from "./ledger";

export interface JournalState extends LedgerState {
  accounts: BrokerAccount[];
}

/**
 * Main-world client for the trading journal.
 *
 * Trades are authored by the trader and stored in `chrome.storage.local` under
 * one ledger key. The broker page's origin never holds journal data.
 */
export class JournalApi {
  readonly version = 1;
  /** Resolves once the first round trip settles. It never rejects. */
  readonly ready: Promise<void>;

  private readonly ledger: LedgerStore;
  private readonly executions: ExecutionStore;

  constructor(storage: StorageApi) {
    this.ledger = new LedgerStore(new StorageJournalPersistence(storage));
    this.executions = new ExecutionStore(new StorageExecutionPersistence(storage));

    this.ready = this.ledger.state().then(
      () => undefined,
      () => undefined,
    );
  }

  async state(): Promise<JournalState> {
    const ledger = await this.ledger.state();
    const accounts = await this.executions.listAccounts().catch(() => []);

    return { ...ledger, accounts };
  }

  async getJournal(): Promise<Journal> {
    const state = await this.state();
    return state.journal;
  }

  async createJournal(name: string): Promise<Journal> {
    return this.ledger.createJournal(name);
  }

  async setActiveJournal(id: string): Promise<void> {
    await this.ledger.setActiveJournal(id);
  }

  async listAccounts(): Promise<BrokerAccount[]> {
    const state = await this.state();
    return state.accounts;
  }

  async addAccount(input: { broker: BrokerId; accountId: string }): Promise<BrokerAccount> {
    return this.executions.addAccount(input);
  }

  async createTrade(input: TradeInput): Promise<TradeSummary> {
    return this.ledger.createTrade(input);
  }

  async updateTrade(id: string, input: TradeInput): Promise<TradeSummary> {
    return this.ledger.updateTrade(id, input);
  }

  async deleteTrade(id: string): Promise<void> {
    await this.ledger.deleteTrade(id);
  }

  async listTrades(query: TradeListQuery = {}): Promise<TradePage> {
    const { journal } = await this.ledger.state();
    const [executions, manual] = await Promise.all([
      this.executions.listExecutions(),
      this.ledger.listManualTrades(),
    ]);

    const projected = projectTrades({ journal, executions, manualTrades: manual });
    const needle = query.symbol?.trim().toLowerCase() ?? "";

    const filtered = projected.filter((trade) => {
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
      const order = compareSummaries(a, b, field);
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
    return this.ledger.getTrade(id);
  }

  async setPolicy(policy: MatchingPolicy): Promise<Journal> {
    return this.ledger.setPolicy(policy);
  }

  // --- The separate import path ---

  /** Parsing is pure and runs in the page; it takes file text and writes nothing. */
  parse(input: { adapterId: BrokerId; content: string }): ParseResult {
    const adapter = getAdapter(input.adapterId);
    if (!adapter) {
      return {
        executions: [],
        errors: [{ row: 0, reason: `Unknown adapter: ${input.adapterId}` }],
        totalRows: 0,
      };
    }

    return adapter.parse(input.content);
  }

  async countExisting(accountId: string, brokerTradeIds: string[]): Promise<number> {
    return this.executions.countExisting(accountId, brokerTradeIds);
  }

  async commitImport(input: CommitImportInput): Promise<ImportResult> {
    return this.executions.commitImport(input);
  }

  async listImports(accountId?: string): Promise<ImportRecord[]> {
    return this.executions.listImports(accountId);
  }

  async clearAccount(accountId: string): Promise<void> {
    await this.executions.clearAccount(accountId);
  }

  async listExecutions(query: ExecutionQuery = {}): Promise<Execution[]> {
    return this.executions.listExecutions(query);
  }

  dispose(): void {
    // Nothing to tear down: the client owns no listeners.
  }
}

function summarySortValue(summary: TradeSummary, field: TradeSortField): number | string {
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

function compareSummaries(a: TradeSummary, b: TradeSummary, field: TradeSortField): number {
  const left = summarySortValue(a, field);
  const right = summarySortValue(b, field);
  if (typeof left === "number" && typeof right === "number") return left - right;
  return String(left).localeCompare(String(right));
}
