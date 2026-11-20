export const STORAGE_REQUEST = "atlas:storage:request";
export const STORAGE_RESPONSE = "atlas:storage:response";
export const STORAGE_CHANGED = "atlas:storage:changed";

export type StorageOperation = "get" | "set" | "remove";
export type StorageArea = "sync" | "local";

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
  key: string;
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
    (value.op === "get" || value.op === "set" || value.op === "remove")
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
