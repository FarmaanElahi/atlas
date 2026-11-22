/**
 * The capital ledger: money the trader put in, took out, or paid away. These
 * entries are the denominator for NAV and every capital-adjusted return.
 */
export type CapitalEventType =
  "initial_balance" | "deposit" | "withdrawal" | "charges" | "carried_forward_pnl";

export interface CapitalEntry {
  id: string;
  journalId: string;
  /** Optional broker account this event belongs to. Display only. */
  accountId: string | null;
  eventType: CapitalEventType;
  /** Always positive except `carried_forward_pnl`, which is signed. */
  amount: number;
  at: number;
  notes: string;
  createdAt: number;
}

export interface CapitalInput {
  eventType: CapitalEventType;
  amount: number;
  at: number;
  notes: string;
  accountId?: string | null;
}

export const CAPITAL_EVENT_TYPES: readonly CapitalEventType[] = [
  "initial_balance",
  "deposit",
  "withdrawal",
  "charges",
  "carried_forward_pnl",
];
