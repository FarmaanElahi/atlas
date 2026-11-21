import {
  BACKUP_ALARM,
  BACKUP_SETTINGS_KEY,
  BACKUP_STATE_KEY,
  buildBackupFile,
  isBackedUpKey,
  isBackupDue,
  nextDueAt,
  parseBackupFile,
  pruneIds,
} from "@atlas/core/lib/backup/bundle";
import type {
  BackupEntry,
  BackupFile,
  BackupKind,
  BackupSchedule,
  BackupSettings,
  BackupStateRecord,
  BackupStatus,
} from "@atlas/core/lib/backup/types";
import { errorMessage } from "@atlas/core/lib/background/protocol";
import { registerBackgroundHandler } from "../utils/router";
import { DriveClient } from "./drive";

const ALARM_PERIOD_MINUTES = 60;

function requestAuthToken(interactive: boolean): Promise<string> {
  return new Promise((resolve, reject) => {
    chrome.identity.getAuthToken({ interactive }, (token) => {
      const error = chrome.runtime.lastError;
      if (error) {
        reject(new Error(error.message ?? "Google authorization failed."));
        return;
      }

      const value: unknown = token;
      if (typeof value === "string") {
        resolve(value);
        return;
      }

      const object = value as { token?: unknown } | null;
      if (object && typeof object.token === "string") {
        resolve(object.token);
        return;
      }

      reject(new Error("Google did not return an access token."));
    });
  });
}

function clearCachedToken(token: string): Promise<void> {
  return new Promise((resolve) => {
    chrome.identity.removeCachedAuthToken({ token }, () => {
      void chrome.runtime.lastError;
      resolve();
    });
  });
}

function restoreId(payload: unknown): string {
  if (typeof payload !== "object" || payload === null) {
    throw new Error("A backup id is required.");
  }
  const id = (payload as { id?: unknown }).id;
  if (typeof id !== "string" || id === "") throw new Error("A backup id is required.");
  return id;
}

function scheduleFrom(payload: unknown): BackupSchedule {
  if (typeof payload !== "object" || payload === null) {
    throw new Error("A schedule is required.");
  }
  const schedule = (payload as { schedule?: unknown }).schedule;
  if (schedule !== "daily" && schedule !== "manual") {
    throw new Error("The schedule must be daily or manual.");
  }
  return schedule;
}

export class BackupService {
  private installed = false;

  install(): void {
    if (this.installed) return;
    this.installed = true;

    registerBackgroundHandler("backup/status", () => this.status());
    registerBackgroundHandler("backup/list", () => this.list());
    registerBackgroundHandler("backup/backup", () => this.backupNow());
    registerBackgroundHandler("backup/restore", (payload) => this.restore(payload));
    registerBackgroundHandler("backup/schedule", (payload) => this.setSchedule(payload));
    registerBackgroundHandler("backup/connect", () => this.connect());
    registerBackgroundHandler("backup/disconnect", () => this.disconnect());
    registerBackgroundHandler("backup/erase", () => this.eraseCloud());
    registerBackgroundHandler("backup/export", () => this.exportBundle());
    registerBackgroundHandler("backup/import", (payload) => this.importBundle(payload));

    chrome.alarms.create(BACKUP_ALARM, { periodInMinutes: ALARM_PERIOD_MINUTES });
    chrome.alarms.onAlarm.addListener((alarm) => {
      if (alarm.name === BACKUP_ALARM) void this.maybeBackup();
    });
    chrome.runtime.onStartup.addListener(() => void this.maybeBackup());
    chrome.runtime.onInstalled.addListener(() => {
      chrome.alarms.create(BACKUP_ALARM, { periodInMinutes: ALARM_PERIOD_MINUTES });
      void this.maybeBackup();
    });

    void this.maybeBackup();
  }

  async status(): Promise<BackupStatus> {
    const [state, settings, connected] = await Promise.all([
      this.readState(),
      this.readSettings(),
      this.isConnected(),
    ]);

    const status: BackupStatus = {
      connected,
      state: connected ? (state.lastError ? "error" : "idle") : "disconnected",
      schedule: settings.schedule,
      lastBackupAt: state.lastBackupAt,
      nextDueAt: nextDueAt(settings.schedule, state.lastBackupAt),
      lastError: state.lastError,
    };

    return status;
  }

  async list(): Promise<BackupEntry[]> {
    const token = await this.token();
    const files = await new DriveClient(token).list();
    return files.map((file) => ({
      id: file.id,
      createdAt: file.createdAt,
      bytes: file.bytes,
      kind: file.kind,
    }));
  }

  async backupNow(): Promise<void> {
    await this.createBackup("manual");
  }

  async restore(payload: unknown): Promise<void> {
    const id = restoreId(payload);
    const token = await this.token();
    const drive = new DriveClient(token);
    const file = parseBackupFile(await drive.download(id));

    // The copy must exist before anything is replaced.
    await this.createBackup("pre-restore");

    const current = await chrome.storage.local.get(null);
    const remove = Object.keys(current).filter((key) => isBackedUpKey(key) && !(key in file.keys));
    if (remove.length > 0) await chrome.storage.local.remove(remove);
    await chrome.storage.local.set(file.keys);

    await this.setState({ lastError: null });
  }

  async setSchedule(payload: unknown): Promise<void> {
    const schedule = scheduleFrom(payload);
    const settings: BackupSettings = { schedule };
    await chrome.storage.local.set({ [BACKUP_SETTINGS_KEY]: settings });
  }

  async connect(): Promise<BackupStatus> {
    await requestAuthToken(true);
    await this.maybeBackup();
    return this.status();
  }

  async disconnect(): Promise<void> {
    try {
      const token = await requestAuthToken(false);
      await clearCachedToken(token);
      await fetch("https://oauth2.googleapis.com/revoke", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ token }),
      }).catch(() => undefined);
    } catch {
      // Already disconnected; nothing to revoke.
    }
  }

  async exportBundle(): Promise<BackupFile> {
    const values = await chrome.storage.local.get(null);
    return buildBackupFile(values, "manual", Date.now(), chrome.runtime.getManifest().version);
  }

  async importBundle(payload: unknown): Promise<void> {
    if (typeof payload !== "object" || payload === null) {
      throw new Error("An Atlas JSON file is required.");
    }

    const file = parseBackupFile((payload as { file?: unknown }).file);
    const allowed: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(file.keys)) {
      if (isBackedUpKey(key)) allowed[key] = value;
    }
    if (Object.keys(allowed).length === 0) throw new Error("The file contains no Atlas data.");

    const current = await chrome.storage.local.get(null);
    const remove = Object.keys(current).filter((key) => isBackedUpKey(key) && !(key in allowed));
    if (remove.length > 0) await chrome.storage.local.remove(remove);
    await chrome.storage.local.set(allowed);
  }

  async eraseCloud(): Promise<void> {
    const token = await this.token();
    await new DriveClient(token).eraseAll();
    await this.disconnect();
    await this.setState({ lastBackupAt: null, lastError: null });
  }

  private async token(): Promise<string> {
    try {
      return await requestAuthToken(false);
    } catch {
      throw new Error("Google Drive is not connected.");
    }
  }

  private async isConnected(): Promise<boolean> {
    try {
      await requestAuthToken(false);
      return true;
    } catch {
      return false;
    }
  }

  private async maybeBackup(): Promise<void> {
    const settings = await this.readSettings();
    if (settings.schedule === "manual") return;

    const state = await this.readState();
    if (!isBackupDue(settings.schedule, state.lastBackupAt, Date.now())) return;
    if (!(await this.isConnected())) return;

    try {
      await this.createBackup("auto");
    } catch (error) {
      await this.setState({ lastError: errorMessage(error) });
    }
  }

  private async createBackup(kind: BackupKind): Promise<void> {
    const token = await this.token();
    const values = await chrome.storage.local.get(null);
    const file = buildBackupFile(values, kind, Date.now(), chrome.runtime.getManifest().version);

    try {
      const drive = new DriveClient(token);
      await drive.upload(file);
      await this.prune(drive);
      await this.setState({ lastBackupAt: file.createdAt, lastError: null });
    } catch (error) {
      await this.setState({ lastError: errorMessage(error) });
      throw error;
    }
  }

  private async prune(drive: DriveClient): Promise<void> {
    try {
      const files = await drive.list();
      for (const id of pruneIds(files)) await drive.remove(id);
    } catch (error) {
      // A failed prune does not fail the backup; the next run retries.
      console.warn("[atlas:backup] Could not prune old backups", error);
    }
  }

  private async readState(): Promise<BackupStateRecord> {
    const values = await chrome.storage.local.get(BACKUP_STATE_KEY);
    const value = values[BACKUP_STATE_KEY] as Partial<BackupStateRecord> | undefined;
    return {
      lastBackupAt: typeof value?.lastBackupAt === "number" ? value.lastBackupAt : null,
      lastError: typeof value?.lastError === "string" ? value.lastError : null,
    };
  }

  private async setState(patch: Partial<BackupStateRecord>): Promise<void> {
    const state = { ...(await this.readState()), ...patch };
    await chrome.storage.local.set({ [BACKUP_STATE_KEY]: state });
  }

  private async readSettings(): Promise<BackupSettings> {
    const values = await chrome.storage.local.get(BACKUP_SETTINGS_KEY);
    const value = values[BACKUP_SETTINGS_KEY] as Partial<BackupSettings> | undefined;
    return { schedule: value?.schedule === "manual" ? "manual" : "daily" };
  }
}

export const backupService = new BackupService();

export function installBackup(): void {
  backupService.install();
}
