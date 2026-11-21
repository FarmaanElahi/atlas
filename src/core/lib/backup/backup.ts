import { PageBridgeClient } from "../bridge/page-bridge";
import { BACKUP_REQUEST, BACKUP_RESPONSE, BACKUP_RPC_TIMEOUT_MS } from "./protocol";
import type { BackupEntry, BackupSchedule, BackupStatus } from "./types";

/** MAIN-world client for the Google Drive backup worker. */
export class BackupApi {
  private readonly bridge = new PageBridgeClient({
    requestType: BACKUP_REQUEST,
    responseType: BACKUP_RESPONSE,
    idPrefix: "atlas-backup",
    timeoutMs: BACKUP_RPC_TIMEOUT_MS,
  });

  status(): Promise<BackupStatus> {
    return this.bridge.request<BackupStatus>({ action: "status" });
  }

  list(): Promise<BackupEntry[]> {
    return this.bridge.request<BackupEntry[]>({ action: "list" });
  }

  backupNow(): Promise<void> {
    return this.bridge.request<void>({ action: "backup" });
  }

  restore(id: string): Promise<void> {
    return this.bridge.request<void>({ action: "restore", payload: { id } });
  }

  setSchedule(schedule: BackupSchedule): Promise<void> {
    return this.bridge.request<void>({ action: "schedule", payload: { schedule } });
  }

  connect(): Promise<BackupStatus> {
    return this.bridge.request<BackupStatus>({ action: "connect" });
  }

  disconnect(): Promise<void> {
    return this.bridge.request<void>({ action: "disconnect" });
  }

  eraseCloud(): Promise<void> {
    return this.bridge.request<void>({ action: "erase" });
  }

  dispose(): void {
    this.bridge.dispose();
  }
}
