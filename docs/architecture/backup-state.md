# Backup state

Status: **canonical** — implemented in `feat/drive-backup`.

Code follows this document; where they disagree, the document is wrong and must
be changed in the same commit.

## What this is

A one-way backup of Atlas data to Google Drive, with a manual restore. The
extension uploads a whole-state bundle; it does not pull changes, merge records,
or resolve conflicts. Google Drive is where the backup lives, not a second copy
of the app.

**Single client is a design assumption.** One browser profile, one Google
account, one writer. Two people or two simultaneous profiles editing the same
data set are not supported, and nothing in this design tries to reconcile them.

Why not two-way sync: it needs change feeds, per-record merges, conflict copies
or tombstones, and a pull schedule, for a second client that does not exist. A
backup gets the durability benefit with a fraction of the machinery.

## Vocabulary

| Term            | Meaning                                                           |
| --------------- | ----------------------------------------------------------------- |
| Backup          | One JSON bundle of every included key, stored in `appDataFolder`. |
| Pre-restore     | A backup taken immediately before a restore, for undo.            |
| Bundle          | The single file format; keys tagged with their storage area.      |
| Due             | 24 hours since the last successful backup, checked on wake.       |
| Allowlisted key | A key this document names for backup; everything else is ignored. |

## Ownership

| State                          | Owner                | Persisted      |
| ------------------------------ | -------------------- | -------------- |
| Backup files, retention        | Google Drive         | yes            |
| OAuth token                    | `chrome.identity`    | yes, by Chrome |
| Schedule, last run, last error | backup state (local) | yes            |
| The data being backed up       | existing app keys    | yes, unchanged |
| Status shown to pages          | backup page reader   | no             |

The service worker is the only writer of backup state. Pages never call Drive.

## What is backed up

| Keys                                                                                                                                                                                                |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `atlas.watchlist.v1.*`, `atlas.chartink.v1.*`, `atlas.ipo.v1.*`, `atlas.journal.v1.settings`, `atlas.journal.v2.ledger`, `atlas.journal.v2.executions` (with `raw` stripped), `atlas.indicators.v1` |

The journal ledger includes the capital ledger, so NAV performance restores with
the trades. It needs no separate key or allowlist entry. Broker accounts and their
`journalId` live in the execution ledger; a legacy bundle's accounts are adopted
by the active journal on first read.

Excluded:

- `atlas.earnings.v1.cache` and `atlas.halal.v1.rows` — server data, rebuilt on
  demand.
- `atlas.backup.v1.*` — schedule, last run, error, and the Drive file index.
- `raw` inside `atlas.journal.v2.executions` — the parsed fills are the source of
  truth; the CSV text is not needed to rebuild trades. Restored imports keep
  their metadata with `hasRaw` cleared.
- Any key not matched by the allowlist, including future keys until this
  document names them.

Every allowlisted key is local in `chrome.storage.local`. The one-time move of
the former sync keys and the indicator scripts is complete, and the sync area is
no longer read. The backup reads local only.

## Bundle

One file per backup, one entry per key:

```ts
interface BackupFile {
  version: 1;
  createdAt: number;
  kind: "auto" | "manual" | "pre-restore";
  appVersion: string;
  keys: Record<string, unknown>;
}
```

- Name: `atlas-backup-YYYY-MM-DDTHH-mm-ss.json`.
- Location: `appDataFolder`, scope `drive.appdata`, plain JSON.
- Drive `appProperties` carry `kind` and `version` so the list can render without
  downloading every file.
- Restore refuses `version` newer than the app supports. v1 has no older schema
  to migrate yet.

## Schedule

- Preference: `daily` (default) or `manual`.
- `daily` runs at most once per 24 hours since the last **successful** backup.
  The worker checks on start, after connect, and on an hourly
  `chrome.alarms` alarm. A missed day runs once on the next browser launch.
- `manual` never runs on its own; "Back up now" is always available.
- A manual backup updates the 24-hour clock.
- The first connect backs up immediately if no backup exists or the newest is
  older than 24 hours.
- No `setTimeout` or `setInterval` drives the schedule; alarms and worker start
  are the only triggers.

## Restore

Restore is manual, from the Backup page, and never happens on install.

1. Confirm the chosen date.
2. Download the bundle and refuse if its schema is newer than the app. Nothing is
   written before this check.
3. Take a `pre-restore` backup of the current state and upload it. If that upload
   fails, abort the restore; local data is untouched.
4. Remove allowlisted keys that exist now but are absent from the bundle. Keys
   outside the allowlist are untouched.
5. Write every key in the bundle to its recorded area. A write failure stops the
   restore and reports it; the pre-restore backup is the way back.
6. Broadcast a restore event so open pages refresh from storage.

The pre-restore file counts toward the seven-backup retention, so the list
always contains the state the restore replaced.

## Retention

After a successful upload, list Atlas backup files, keep the newest seven, and
delete the rest. Automatic, manual, and pre-restore all count. A failed prune
does not fail the backup; it retries on the next run.

## Failures

| Condition                 | Behaviour                                               |
| ------------------------- | ------------------------------------------------------- |
| Offline                   | Keep the local change, retry with backoff, stay `idle`. |
| Token revoked             | `connected: false`, Reconnect action, backup untouched. |
| Drive quota or HTTP error | `error` with message, Retry action.                     |
| Schema newer than app     | Refuse restore; write nothing.                          |
| Pre-restore upload fails  | Abort restore; local data untouched.                    |
| Worker evicted            | Schedule and last run live in local, so it resumes.     |

The app never blocks on backup. A backup failure is visible, not fatal.

## Surfaces

One widget-bar page, **Backup**:

- Connection state and Connect / Reconnect / Disconnect.
- State, last backup, and next due.
- **Back up now**.
- Schedule preference: Daily or Manual.
- The seven backups with date, kind, size, and Restore.
- Erase cloud, behind its own confirmation.

## Invariants

These are the test names.

1. `backup includes every allowlisted key and no cache`
2. `backup strips raw csv but keeps import metadata`
3. `manual backup resets the daily clock`
4. `missed daily run happens once on launch`
5. `retention keeps the newest seven of every kind`
6. `restore takes a pre-restore backup before writing`
7. `restore removes allowlisted keys created after the bundle`
8. `restore leaves non-allowlisted keys untouched`
9. `restore refuses a newer schema and writes nothing`
10. `restore never runs without an explicit call`
11. `disconnect keeps the cloud files; erase removes them`
12. `no setInterval or setTimeout drives the schedule`

## Acceptance

- Connect with the unpacked dev client ID, grant `drive.appdata`, and see
  connected state.
- Back up now writes one bundle; the list shows it; an eighth backup prunes the
  oldest.
- Daily schedule: a run older than 24 hours fires on start; a fresh one does not.
- Restore a backup: pre-restore appears, local keys return to the chosen date, a
  journal created after the backup is removed, pages refresh.
- Disconnect keeps the files; erase deletes them and disconnects.
- A revoked token shows Reconnect; the previous backup is intact.

Verified against the live Drive on 21 Nov 2026: connect, automatic backup on
first connect, manual backup, restore with its pre-restore copy, and the daily /
manual schedule toggle. A deeper rollback added a temporary manual trade (buy 10
at 100, sell 10 at 110), took the ledger from 35 to 36 trades, then restored the
pre-test bundle: the count returned to 35, the temporary trade disappeared, and
the imported PARACABLES entry (`Buy 4,000` at 62.55) and exit (`Sell 4,000` at
62.21) stayed byte-identical in the expanded table. Pruning past seven and
disconnect/erase are covered by unit tests but were not exercised against
Drive.

## Migration

- **One-time move, done and closed.** The former `chrome.storage.sync` keys and
  the indicator scripts were copied into `chrome.storage.local`, verified, and
  the sync originals removed. The temporary Migration page, the `migrate()`
  method, and the marker-based default are deleted; the bridge reads and writes
  local only.
- Indicators now live in `chrome.storage.local` under `atlas.indicators.v1`.
- A fixed manifest `key` gives every build — dev, release, zip, and store — the
  extension ID `cflpefookecanpclmmgedjkfghjbcplf`. Only the public key is
  committed; the private key is not needed. The OAuth client is a Chrome
  Extension client registered for that ID.

## Delivery

1. **Storage local** — done: every key and the indicator scripts are local, and
   the bridge is local-only. The temporary migration page and `migrate()` were
   removed after verification.
2. **Drive client** — done: OAuth in the worker, `appDataFolder`, upload,
   download, delete, and the schema envelope.
3. **Backup engine** — done: allowlist reader, bundle builder, hourly alarm,
   retention, state key, and status.
4. **Backup page** — done: bridge, status, Back up now, schedule, list, connect,
   disconnect, and erase.
5. **Restore** — done: pre-restore, full replacement, schema refusal, and the
   page refresh event.
6. **Acceptance** — connect, auto/manual backup, restore, and schedule verified
   in Chrome; the docs are current.

## Out of scope

Two-way sync, change feeds, merges, conflict copies, tombstones, per-key Drive
files, real-time uploads, automatic restore, encryption, raw CSV in backups,
cache keys in backups, and account email display.

## Decided

- **Backup and restore** (chosen) over two-way sync: single client, no merge, no
  conflicts.
- **All data local** (chosen) over split sync/local areas: one storage path, one
  backup reader, and no sync quota for the journal. The one-time move of the old
  sync keys is complete, and the app no longer touches sync.
- **One bundle** (chosen) over one file per key: restore is whole-state.
- **Newest seven** (chosen): a bounded history that always includes the
  pre-restore copy.
- **Daily on first wake** (chosen) over a fixed clock time: Chrome being closed
  must not skip a day.
- **Fixed manifest key** (chosen) over per-folder IDs: one OAuth client works for
  every build, and Drive backups line up with one stable extension ID.
- **No email scope** (chosen): connected state is enough.
- **Never auto-restore** (chosen): a fresh profile offers the backup.
