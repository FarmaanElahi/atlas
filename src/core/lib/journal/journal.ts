import { PageBridgeClient } from "../bridge/page-bridge";
import { getAdapter } from "./adapters";
import {
  JOURNAL_REQUEST,
  JOURNAL_RESPONSE,
  JOURNAL_RPC_TIMEOUT_MS,
  type JournalRequestPayload,
} from "./protocol";
import type {
  BrokerAccount,
  BrokerId,
  CommitImportInput,
  Execution,
  ExecutionQuery,
  ImportRecord,
  ImportResult,
  Journal,
  ParseResult,
} from "./types";
import type { TradeInput, TradeListQuery, TradePage, TradeSummary } from "./trade";
import type { JournalState } from "./store";

/**
 * Main-world client for the trading journal.
 *
 * Trades are authored by the trader and stored in extension-origin IndexedDB in
 * the service worker. The broker page's origin never holds journal data.
 */
export class JournalApi {
  readonly version = 1;
  /** Resolves once the first round trip settles. It never rejects. */
  readonly ready: Promise<void>;

  private readonly bridge = new PageBridgeClient({
    requestType: JOURNAL_REQUEST,
    responseType: JOURNAL_RESPONSE,
    idPrefix: "atlas-journal",
    timeoutMs: JOURNAL_RPC_TIMEOUT_MS,
  });

  constructor() {
    this.ready = this.bridge.request({ op: "state" }).then(
      () => undefined,
      () => undefined,
    );
  }

  async state(): Promise<JournalState> {
    return this.request<JournalState>({ op: "state" });
  }

  async getJournal(): Promise<Journal> {
    const state = await this.state();
    return state.journal;
  }

  async createJournal(name: string): Promise<Journal> {
    return this.request<Journal>({ op: "createJournal", name });
  }

  async setActiveJournal(id: string): Promise<void> {
    await this.request({ op: "setActiveJournal", journalId: id });
  }

  async listAccounts(): Promise<BrokerAccount[]> {
    const state = await this.state();
    return state.accounts;
  }

  async addAccount(input: { broker: BrokerId; accountId: string }): Promise<BrokerAccount> {
    return this.request<BrokerAccount>({
      op: "addAccount",
      broker: input.broker,
      accountId: input.accountId,
    });
  }

  // `id` is reserved by the page bridge for request correlation, so every
  // trade reference travels as `tradeId`.
  async createTrade(input: TradeInput): Promise<TradeSummary> {
    return this.request<TradeSummary>({ op: "createTrade", input });
  }

  async updateTrade(id: string, input: TradeInput): Promise<TradeSummary> {
    return this.request<TradeSummary>({ op: "updateTrade", tradeId: id, input });
  }

  async deleteTrade(id: string): Promise<void> {
    await this.request({ op: "deleteTrade", tradeId: id });
  }

  async listTrades(query: TradeListQuery = {}): Promise<TradePage> {
    return this.request<TradePage>({ op: "listTrades", query });
  }

  async getTrade(id: string): Promise<TradeSummary | null> {
    return this.request<TradeSummary | null>({ op: "getTrade", tradeId: id });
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
    return this.request<number>({ op: "countExisting", accountId, brokerTradeIds });
  }

  async commitImport(input: CommitImportInput): Promise<ImportResult> {
    return this.request<ImportResult>({ op: "commitImport", ...input });
  }

  async listImports(accountId?: string): Promise<ImportRecord[]> {
    return this.request<ImportRecord[]>({ op: "listImports", accountId });
  }

  async clearAccount(accountId: string): Promise<void> {
    await this.request({ op: "clearAccount", accountId });
  }

  async listExecutions(query: ExecutionQuery = {}): Promise<Execution[]> {
    return this.request<Execution[]>({ op: "listExecutions", query });
  }

  dispose(): void {
    this.bridge.dispose();
  }

  private request<T>(payload: JournalRequestPayload): Promise<T> {
    return this.bridge.request<T>(payload);
  }
}
