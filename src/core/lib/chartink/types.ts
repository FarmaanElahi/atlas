import type { PlatformSymbol } from "../earnings/types";

/** A saved reference to a scan hosted outside Atlas. */
export interface ExternalScan {
  /** Atlas-owned record id. */
  id: string;
  /** Source discriminator. ChartInk is the only source in v1. */
  type: "chartink";
  name: string;
  url: string;
  /** The source's own id, kept as a string because other sources may not use numbers. */
  externalId: string;
  slug: string;
  /** Column keys hidden by the user for this scan. */
  hiddenColumns: string[];
  /** Per-scan column width weights. Keys are `symbol` or a ChartInk column key. */
  columnWidths: Record<string, number>;
}

export type ScanColumnKind = "text" | "number" | "percent" | "volume";

export interface ScanColumn {
  key: string;
  label: string;
  kind: ScanColumnKind;
}

export interface ScanRow {
  /** Stable row key for the current symbol. */
  key: string;
  /** NSE identity when the source provides a usable NSE code. */
  platform: PlatformSymbol | null;
  /** The source's symbol code, even when it cannot be translated to the host. */
  tradingSymbol: string;
  company: string;
  values: Record<string, unknown>;
}

/** One fresh response from ChartInk. Never persisted. */
export interface ChartInkSnapshot {
  externalId: string;
  slug: string;
  name: string;
  columns: ScanColumn[];
  rows: ScanRow[];
  fetchedAt: number;
}

export interface ChartInkState {
  scans: ExternalScan[];
  activeScanId: string | null;
  status: "idle" | "loading" | "ready" | "error";
  columns: ScanColumn[];
  rows: ScanRow[];
  updatedAt: number | null;
  error: string | null;
  /** Hide confirmed non-halal rows; persisted as a ChartInk setting. */
  showOnlyHalal: boolean;
}

/** A global grouping of number keys. Keys map to watchlists per host. */
export interface ShortcutGroup {
  id: string;
  keys: number[];
}

/** Number key -> host watchlist id for the current host. */
export type ShortcutBindings = Record<string, string>;

export type ShortcutToggleResult =
  | {
      action: "added";
      key: number;
      listId: string;
      listTitle: string;
    }
  | {
      action: "removed";
      key: number;
      listId: string;
      listTitle: string;
    }
  | {
      action: "moved";
      key: number;
      listId: string;
      listTitle: string;
      fromListTitle: string;
    }
  | {
      action: "not-configured" | "unavailable";
      key: number;
    };

export interface ChartInkAddScanInput {
  name: string;
  url: string;
}
