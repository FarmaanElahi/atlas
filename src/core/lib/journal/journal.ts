import { PageBridgeClient } from "../bridge/page-bridge";
import { getAdapter } from "./adapters";
import {
  JOURNAL_REQUEST,
  JOURNAL_RESPONSE,
  JOURNAL_RPC_TIMEOUT_MS,
  type JournalRequestPayload,
} from "./protocol";
import type {
  AnnotationMap,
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
  TradePage,
  TradeQuery,
} from "./types";
import type { JournalState } from "./store";

/**
 * Main-world client for the journal ledger.
 *
 * The ledger lives in extension-origin IndexedDB inside the service worker. This
 * client only carries requests; trade bytes never enter the broker page's
 * storage.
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

  async clearAccount(accountId: string): Promise<void> {
    await this.request({ op: "clearAccount", accountId });
  }

  /**
   * Parsing is pure and runs in the page: it takes file text, writes nothing,
   * and reports row-level failures instead of rejecting the whole file.
   */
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

  async listTrades(query: TradeQuery = {}): Promise<TradePage> {
    return this.request<TradePage>({ op: "listTrades", query });
  }

  async listExecutions(query: ExecutionQuery = {}): Promise<Execution[]> {
    return this.request<Execution[]>({ op: "listExecutions", query });
  }

  async setMatchingPolicy(policy: MatchingPolicy): Promise<Journal> {
    return this.request<Journal>({ op: "setPolicy", policy });
  }

  async setAnnotation(tradeKey: string, notes: string): Promise<void> {
    await this.request({ op: "setAnnotation", tradeKey, notes });
  }

  async listAnnotations(): Promise<AnnotationMap> {
    return this.request<AnnotationMap>({ op: "listAnnotations" });
  }

  dispose(): void {
    this.bridge.dispose();
  }

  private request<T>(payload: JournalRequestPayload): Promise<T> {
    return this.bridge.request<T>(payload);
  }
}
