export const STORAGE_REQUEST = "atlas:storage:request";
export const STORAGE_RESPONSE = "atlas:storage:response";
export const STORAGE_CHANGED = "atlas:storage:changed";

export type StorageOperation = "get" | "set" | "remove" | "migrate";
export type StorageArea = "sync" | "local";

/** Written to local once the one-click move has verified everything. */
export const STORAGE_MIGRATION_KEY = "atlas.migration.v1.storage";

export interface StorageMigrationReport {
  copied: number;
  verified: number;
  removed: number;
  indicators: boolean;
  skipped: string[];
}

export interface StorageMigrationMarker {
  version: 1;
  completedAt: number;
  copied: number;
  indicators: boolean;
}

export interface StorageChange {
  oldValue?: unknown;
  newValue?: unknown;
}

export type StorageChanges = Record<string, StorageChange>;

export interface StorageChangedEvent {
  type: typeof STORAGE_CHANGED;
  area: StorageArea;
  changes: StorageChanges;
}

export interface StorageRequest {
  type: typeof STORAGE_REQUEST;
  id: string;
  op: StorageOperation;
  /** Absent for the migrate operation. */
  key?: string;
  area?: StorageArea;
  value?: unknown;
}

export type StorageResponse =
  | {
      type: typeof STORAGE_RESPONSE;
      id: string;
      ok: true;
      value?: unknown;
    }
  | {
      type: typeof STORAGE_RESPONSE;
      id: string;
      ok: false;
      error: string;
    };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function isStorageRequest(value: unknown): value is StorageRequest {
  if (!isRecord(value)) return false;

  return (
    value.type === STORAGE_REQUEST &&
    (value.op === "get" || value.op === "set" || value.op === "remove" || value.op === "migrate")
  );
}

export function isStorageResponse(value: unknown): value is StorageResponse {
  return isRecord(value) && value.type === STORAGE_RESPONSE;
}

export function isStorageChanged(value: unknown): value is StorageChangedEvent {
  return (
    isRecord(value) &&
    value.type === STORAGE_CHANGED &&
    (value.area === "sync" || value.area === "local") &&
    isRecord(value.changes)
  );
}

export function isStorageArea(value: unknown): value is StorageArea {
  return value === "sync" || value === "local";
}
