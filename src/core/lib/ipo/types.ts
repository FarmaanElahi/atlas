import type { IpoRange } from "./protocol";

export interface IpoRow {
  key: string;
  exchange: string;
  tradingSymbol: string;
  company: string;
  firstBarTime: number;
  ipoDate: number;
  listedAt: string;
  ageDays: number;
  last: number | null;
  change: number | null;
  valueTraded: number | null;
  listingPerformance: number | null;
  listingPrice: number | null;
  offerPrice: number | null;
  priceRange: string | null;
  offerPerformance: number | null;
  issueAmount: number | null;
  marketCap: number | null;
  offeredShares: number | null;
}

export interface IpoSnapshot {
  rows: IpoRow[];
  fetchedAt: number;
  range: IpoRange;
}

export interface IpoState {
  status: "idle" | "loading" | "ready" | "error";
  range: IpoRange;
  hiddenColumns: string[];
  columnWidths: Record<string, number>;
  rows: IpoRow[];
  fetchedAt: number | null;
  error: string | null;
}
