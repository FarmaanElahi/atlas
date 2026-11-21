import type { BackupFile, BackupKind, BackupSchedule } from "./types";

export const BACKUP_VERSION = 1;
export const BACKUP_RETENTION = 7;
export const BACKUP_INTERVAL_MS = 24 * 60 * 60 * 1000;

export const BACKUP_STATE_KEY = "atlas.backup.v1.state";
export const BACKUP_SETTINGS_KEY = "atlas.backup.v1.settings";
export const BACKUP_ALARM = "atlas.backup.daily";
export const EXECUTIONS_KEY = "atlas.journal.v2.executions";

const PREFIXES = ["atlas.watchlist.v1.", "atlas.chartink.v1.", "atlas.ipo.v1."] as const;

const EXACT = new Set([
  "atlas.journal.v1.settings",
  "atlas.journal.v2.ledger",
  EXECUTIONS_KEY,
  "atlas.indicators.v1",
]);

/** Only user-authored keys are backed up. Caches and backup state are not. */
export function isBackedUpKey(key: string): boolean {
  return EXACT.has(key) || PREFIXES.some((prefix) => key.startsWith(prefix));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The executions key embeds the raw CSV. The parsed fills are enough to rebuild. */
export function stripExecutions(value: unknown): unknown {
  if (!isRecord(value)) return value;

  const next: Record<string, unknown> = { ...value };
  delete next.raw;

  if (Array.isArray(next.imports)) {
    next.imports = next.imports.map((item) => (isRecord(item) ? { ...item, hasRaw: false } : item));
  }

  return next;
}

export function buildBackupFile(
  values: Record<string, unknown>,
  kind: BackupKind,
  now: number,
  appVersion: string,
): BackupFile {
  const keys: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(values)) {
    if (!isBackedUpKey(key)) continue;
    keys[key] = key === EXECUTIONS_KEY ? stripExecutions(value) : value;
  }

  return { version: BACKUP_VERSION, createdAt: now, kind, appVersion, keys };
}

export function parseBackupFile(raw: unknown): BackupFile {
  if (!isRecord(raw)) throw new Error("The backup file is not an object.");
  if (raw.version !== BACKUP_VERSION) {
    throw new Error(
      `This backup uses schema ${String(raw.version)}; this build supports ${BACKUP_VERSION}.`,
    );
  }
  if (!isRecord(raw.keys)) throw new Error("The backup file has no keys.");
  if (typeof raw.createdAt !== "number" || !Number.isFinite(raw.createdAt)) {
    throw new Error("The backup file has no creation time.");
  }

  return {
    version: BACKUP_VERSION,
    createdAt: raw.createdAt,
    kind: raw.kind === "manual" || raw.kind === "pre-restore" ? raw.kind : "auto",
    appVersion: typeof raw.appVersion === "string" ? raw.appVersion : "",
    keys: raw.keys,
  };
}

export function nextDueAt(schedule: BackupSchedule, lastBackupAt: number | null): number | null {
  if (schedule === "manual" || lastBackupAt === null) return null;
  return lastBackupAt + BACKUP_INTERVAL_MS;
}

export function isBackupDue(
  schedule: BackupSchedule,
  lastBackupAt: number | null,
  now: number,
): boolean {
  if (schedule === "manual") return false;
  return lastBackupAt === null || now - lastBackupAt >= BACKUP_INTERVAL_MS;
}

/** Newest first, ids beyond the retention window are returned for deletion. */
export function pruneIds(
  files: readonly { id: string; createdAt: number }[],
  keep = BACKUP_RETENTION,
): string[] {
  return [...files]
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(keep)
    .map((file) => file.id);
}
