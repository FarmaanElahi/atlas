export type BackupSchedule = "daily" | "manual";
export type BackupKind = "auto" | "manual" | "pre-restore";
export type BackupState = "disconnected" | "idle" | "running" | "restore" | "error";

export interface BackupStatus {
  connected: boolean;
  state: BackupState;
  schedule: BackupSchedule;
  lastBackupAt: number | null;
  nextDueAt: number | null;
  lastError: string | null;
}

export interface BackupEntry {
  id: string;
  createdAt: number;
  bytes: number;
  kind: BackupKind;
}

export interface BackupFile {
  version: 1;
  createdAt: number;
  kind: BackupKind;
  appVersion: string;
  keys: Record<string, unknown>;
}

export interface BackupStateRecord {
  lastBackupAt: number | null;
  lastError: string | null;
}

export interface BackupSettings {
  schedule: BackupSchedule;
}
