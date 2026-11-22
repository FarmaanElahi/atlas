# Backup API

Status: **internal v1** — implemented in `feat/drive-backup`.

Code:

- `src/background/backup/` — Drive client, OAuth, schedule, retention, restore (new).
- `src/core/lib/backup/` — shared types and the page client (new).
- `src/core/pages/backup/Backup.svelte` — the Backup page (new).
- `src/content/backup/backup-bridge.ts` — page-to-worker bridge (new).

Related: [Storage API](storage.md), [Background bridge](background-bridge.md),
[Widget bar API](widget-bar.md), [Journal API](journal.md),
[Backup state](../architecture/backup-state.md).

## Purpose

Google Drive is a backup target, not a sync peer. The extension uploads a
whole-state bundle and restores one on demand. It never pulls changes
continuously, merges records, or restores without the user asking.

The service worker owns the loop: token, schedule, upload, retention, restore.
Pages read status and issue commands through the bridge. The page API is exposed
as `window.atlasBackup`.

## Contract

```ts
type BackupSchedule = "daily" | "manual";

type BackupState = "disconnected" | "idle" | "running" | "restore" | "error";

interface BackupStatus {
  connected: boolean;
  state: BackupState;
  schedule: BackupSchedule;
  lastBackupAt: number | null;
  nextDueAt: number | null;
  lastError: string | null;
}

interface BackupEntry {
  id: string;
  createdAt: number;
  bytes: number;
  kind: "auto" | "manual" | "pre-restore";
}

interface BackupApi {
  status(): Promise<BackupStatus>;
  list(): Promise<BackupEntry[]>;
  backupNow(): Promise<void>;
  restore(id: string): Promise<void>;
  setSchedule(schedule: BackupSchedule): Promise<void>;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  eraseCloud(): Promise<void>;
  subscribe(listener: (status: BackupStatus) => void): () => void;
}
```

- `connect` is the only call that may open a Google consent window. It is
  explicit; nothing connects on install.
- After the first grant the worker acquires tokens silently. A revoked token
  surfaces as `connected: false` with a reconnect action; the backup stays on
  Drive.
- `disconnect` revokes the cached token and leaves the Drive files.
  `eraseCloud` deletes every Atlas file in `appDataFolder`, then disconnects.
- `restore` is manual and never automatic. It downloads and validates the bundle
  before taking a pre-restore backup, and aborts if that backup cannot upload.
- `backupNow` is always available, including when the schedule is `manual`.

## What is backed up

Every user-authored key, all in `chrome.storage.local`:

| Keys                                                                                                                                                                                                |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `atlas.watchlist.v1.*`, `atlas.chartink.v1.*`, `atlas.ipo.v1.*`, `atlas.journal.v1.settings`, `atlas.journal.v2.ledger`, `atlas.journal.v2.executions` (with `raw` stripped), `atlas.indicators.v1` |

The capital ledger lives inside `atlas.journal.v2.ledger`, so it restores with
the journal without a new key or allowlist entry. Broker accounts live inside
`atlas.journal.v2.executions` and carry their `journalId`; an older bundle's
accounts are adopted by the active journal on first read.

Excluded: `atlas.earnings.v1.cache`, `atlas.halal.v1.rows`, the backup's own
metadata (`atlas.backup.v1.*`), and `raw` inside the executions key. Import
records keep their metadata, with `hasRaw` cleared because the CSV text is not
in the bundle.

## Schedule

- `daily` is the default. At most one automatic backup runs per 24 hours since
  the last successful backup. It is checked when the worker starts and by an
  hourly `chrome.alarms` alarm. A run missed because Chrome was closed happens
  once on the next launch.
- `manual` disables the automatic run. "Back up now" always works.
- The first connect runs a backup immediately when none exists or the newest is
  older than 24 hours.
- A manual backup resets the 24-hour clock.

## Failures

- A failed run leaves `state: "error"`, `lastError`, and a Retry action. The
  previous backup is untouched.
- Retries use exponential backoff with jitter. Offline failures queue the next
  attempt; the app never blocks on backup.
- A schema newer than the app refuses restore; nothing is partially written.

## Non-goals

- Two-way sync, change feeds, merging, conflict copies, tombstones.
- Automatic restore.
- Encryption; the bundle is plain JSON in the user's Drive.
- Raw CSV, cache keys, or one Drive file per key.
- Account email display. The page shows connected state only.
