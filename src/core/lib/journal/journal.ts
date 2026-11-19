import type { StorageApi } from "../storage/storage";
import { LedgerStore } from "./ledger";
import { ExecutionStore } from "./store";
import { StorageExecutionPersistence } from "./storage-executions";
import { StorageJournalPersistence } from "./storage-persistence";
import { importedTrades } from "./grouping";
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
    return this.ledger.listTrades(query);
  }

  async getTrade(id: string): Promise<TradeSummary | null> {
    return this.ledger.getTrade(id);
  }

  /**
   * Groups an account's fills into trades with the matching engines and stores
   * them. Idempotent: re-importing the same fills creates nothing new.
   */
  async importExecutions(
    accountId: string,
    policy: MatchingPolicy,
  ): Promise<{ created: number; skipped: number }> {
    const { journal } = await this.ledger.state();
    const executions = await this.executions.listExecutions({ accountIds: [accountId] });
    const trades = importedTrades(executions, journal.id, policy);
    return this.ledger.addTrades(trades);
  }

  async mergeTrades(ids: string[]): Promise<TradeSummary> {
    return this.ledger.mergeTrades(ids);
  }

  async splitTrade(id: string, fillIds: string[]): Promise<[TradeSummary, TradeSummary]> {
    return this.ledger.splitTrade(id, fillIds);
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
