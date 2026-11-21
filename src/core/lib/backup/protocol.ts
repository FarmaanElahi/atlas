export const BACKUP_REQUEST = "atlas:backup:request";
export const BACKUP_RESPONSE = "atlas:backup:response";
export const BACKUP_RPC_TIMEOUT_MS = 180_000;

export type BackupAction =
  "status" | "list" | "backup" | "restore" | "schedule" | "connect" | "disconnect" | "erase";

export interface BackupRequest {
  type: typeof BACKUP_REQUEST;
  action: BackupAction;
  payload?: unknown;
}

export function isBackupRequest(value: unknown): value is BackupRequest {
  if (typeof value !== "object" || value === null) return false;
  const request = value as { type?: unknown; action?: unknown };
  return (
    request.type === BACKUP_REQUEST &&
    (request.action === "status" ||
      request.action === "list" ||
      request.action === "backup" ||
      request.action === "restore" ||
      request.action === "schedule" ||
      request.action === "connect" ||
      request.action === "disconnect" ||
      request.action === "erase" ||
      request.action === "export" ||
      request.action === "import")
  );
}
