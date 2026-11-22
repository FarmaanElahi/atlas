import type { StorageApi } from "../storage/storage";
import { LedgerStore } from "./ledger";
import { ExecutionStore } from "./store";
import { StorageExecutionPersistence } from "./storage-executions";
import { StorageJournalPersistence } from "./storage-persistence";
import { projectTrades } from "./projection";
import { summarizeCapital, type CapitalSummary, type PerformanceInput } from "./performance";
import { summarizeTrade, totalsOf } from "./trade";
import type { TradeSortField } from "./trade";
import { getAdapter } from "./adapters";
import type { CapitalEntry, CapitalInput } from "./capital";
import type {
  BrokerAccount,
  BrokerId,
  CommitImportInput,
  CreateAccountInput,
  Execution,
  ExecutionQuery,
  ImportRecord,
  ImportResult,
  Journal,
  MatchingPolicy,
  ParseResult,
} from "./types";
import type { Trade, TradeInput, TradeListQuery, TradePage, TradeSummary } from "./trade";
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
  readonly version = 2;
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
    const accounts = await this.executions.listAccounts(ledger.journal.id);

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

  async listCapital(): Promise<CapitalEntry[]> {
    return this.ledger.listCapital();
  }

  async addCapital(input: CapitalInput): Promise<CapitalEntry> {
    const { journal } = await this.ledger.state();
    const accounts = await this.executions.listAccounts(journal.id);
    if (!accounts.some((account) => account.id === input.accountId)) {
      throw new Error("Choose an account that belongs to this journal.");
    }

    return this.ledger.addCapital(input);
  }

  async deleteCapital(id: string): Promise<void> {
    await this.ledger.deleteCapital(id);
  }

  /**
   * NAV and capital-adjusted performance for the whole active journal. Trade
   * filtering in the table does not narrow this: the denominator must always
   * cover the full book.
   */
  async performance(
    input: Pick<PerformanceInput, "since" | "until" | "now"> = {},
  ): Promise<CapitalSummary> {
    const { journal } = await this.ledger.state();
    const [entries, trades] = await Promise.all([
      this.ledger.listCapital(),
      this.projectedTrades(journal),
    ]);

    return summarizeCapital({
      entries,
      trades: trades.map((trade) => summarizeTrade(trade)),
      since: input.since,
      until: input.until,
      now: input.now,
    });
  }

  async addAccount(input: CreateAccountInput): Promise<BrokerAccount> {
    const { journal } = await this.ledger.state();
    return this.executions.addAccount(journal.id, input);
  }

  async deleteAccount(id: string): Promise<void> {
    const { journal } = await this.ledger.state();
    const accounts = await this.executions.listAccounts(journal.id);
    if (!accounts.some((account) => account.id === id)) {
      throw new Error("That account does not belong to this journal.");
    }

    const capital = await this.ledger.listCapital();
    if (capital.some((entry) => entry.accountId === id)) {
      throw new Error("This account has capital entries. Delete those entries first.");
    }

    await this.executions.deleteAccount(id);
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
    const projected = await this.projectedTrades(journal);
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

  /** Merge derived trades by claiming their executions in one override. */
  async mergeTrades(ids: string[]): Promise<void> {
    if (ids.length < 2) throw new Error("Select at least two trades to merge.");

    const { journal } = await this.ledger.state();
    const page = await this.listTrades({});
    const selected = page.trades
      .map((summary) => summary.trade)
      .filter((trade) => ids.includes(trade.id));

    if (selected.length < 2) throw new Error("Those trades no longer exist.");

    const first = selected[0]!;
    const samePosition = selected.every(
      (trade) =>
        trade.accountId === first.accountId &&
        trade.symbol.exchange === first.symbol.exchange &&
        trade.symbol.tradingSymbol === first.symbol.tradingSymbol &&
        trade.direction === first.direction,
    );
    if (!samePosition) {
      throw new Error("Merged trades must share account, symbol, and direction.");
    }

    const executionIds = [...new Set(selected.flatMap(executionIdsOf))];
    if (executionIds.length === 0) throw new Error("Only imported trades can be merged.");

    await this.writeOverride(journal.id, executionIds, [executionIds]);
  }

  /** Split one derived trade into the chosen fills and the remainder. */
  async splitTrade(id: string, fillIds: string[]): Promise<void> {
    const { journal } = await this.ledger.state();
    const page = await this.listTrades({});
    const trade = page.trades.map((summary) => summary.trade).find((item) => item.id === id);
    if (!trade) throw new Error("That trade no longer exists.");
    if (trade.source !== "imported") throw new Error("Only imported trades can be split.");

    const selected = new Set(fillIds);
    const moved = trade.fills
      .filter((fill) => selected.has(fill.id))
      .flatMap((fill) => fill.executionIds);
    const kept = trade.fills
      .filter((fill) => !selected.has(fill.id))
      .flatMap((fill) => fill.executionIds);

    if (moved.length === 0 || kept.length === 0) {
      throw new Error("A split needs fills on both sides.");
    }

    await this.writeOverride(journal.id, [...moved, ...kept], [moved, kept]);
  }

  private async projectedTrades(journal: Journal): Promise<Trade[]> {
    const accounts = await this.executions.listAccounts(journal.id);
    const accountIds = accounts.map((account) => account.id);
    const [executions, manual, overrides] = await Promise.all([
      this.executions.listExecutions({ accountIds }),
      this.ledger.listManualTrades(),
      this.ledger.listOverrides(journal.id),
    ]);

    return projectTrades({ journal, executions, manualTrades: manual, overrides });
  }

  private async writeOverride(
    journalId: string,
    executionIds: string[],
    groups: string[][],
  ): Promise<void> {
    const claimed = new Set(executionIds);
    const existing = await this.ledger.listOverrides(journalId);

    for (const override of existing) {
      if (override.executionIds.every((executionId: string) => claimed.has(executionId))) {
        await this.ledger.deleteOverride(override.id);
      }
    }

    await this.ledger.putOverride({
      id: `override-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      journalId,
      executionIds,
      groups,
    });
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
    const { journal } = await this.ledger.state();
    const accounts = await this.executions.listAccounts(journal.id);
    if (!accounts.some((account) => account.id === input.accountId)) {
      throw new Error("Choose an account that belongs to this journal.");
    }

    return this.executions.commitImport(input);
  }

  async listImports(accountId?: string): Promise<ImportRecord[]> {
    const { journal } = await this.ledger.state();
    const accounts = await this.executions.listAccounts(journal.id);
    const ids = accounts.map((account) => account.id);
    if (accountId !== undefined && !ids.includes(accountId)) return [];
    return this.executions.listImports(accountId === undefined ? ids : [accountId]);
  }

  async listExecutions(query: ExecutionQuery = {}): Promise<Execution[]> {
    const { journal } = await this.ledger.state();
    const accounts = await this.executions.listAccounts(journal.id);
    const ids = accounts.map((account) => account.id);
    const allowed = query.accountIds ? query.accountIds.filter((id) => ids.includes(id)) : ids;

    return this.executions.listExecutions({ ...query, accountIds: allowed });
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

function executionIdsOf(trade: Trade): string[] {
  return trade.fills.flatMap((fill) => fill.executionIds);
}
