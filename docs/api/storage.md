# Storage API

Status: **internal v1**

Code:

- `src/core/lib/storage/storage.ts` — MAIN-world client at `window.atlasStorage`
- `src/core/lib/storage/protocol.ts` — message contract and migration types
- `src/core/lib/bridge/page-bridge.ts` — shared page transport mechanics
- `src/content/storage/storage-bridge.ts` — isolated-world storage bridge and migration
- `src/content/bridge/page-bridge.ts` — shared content-script transport handler
- `public/manifest.json` — `storage` permission

Related: [Background bridge](background-bridge.md),
[Atlas architecture](../architecture.md), [Backup API](backup.md).

## Purpose

The Storage API is a small key-value layer over `chrome.storage.local`. It is the
shared persistence primitive for Atlas-owned state: watchlists, ChartInk, IPO,
journal settings, and the journal ledgers.

`chrome.storage.sync` remains readable only for the one-click migration. Once
the migration marker exists, every caller defaults to local and the sync keys are
gone.

## Why a bridge

Atlas runs in two worlds:

- `main.js` is in the page's MAIN world so it can capture and use the
  TradingView widget.
- `content.js` is a normal isolated content script.

MAIN-world scripts cannot use extension APIs: `chrome.storage` is undefined in
that world. The isolated content script can use `chrome.storage.local` after the
extension declares the `storage` permission.

The two worlds communicate through the shared page bridge (see
[Background bridge](background-bridge.md)). The storage channel is:

```text
window.atlasStorage
  → atlas:storage:request
  → content script
  → chrome.storage.local (sync until the migration marker exists)
  → atlas:storage:response
  → caller promise

chrome.storage.onChanged
  → content script
  → atlas:storage:changed
  → StorageApi subscribers
```

Storage itself does not use the service worker. The page transport mechanics are
shared with other features; each feature keeps its own wire names. There is no
host-page bridge to the extension; `postMessage` stays inside the same top-level
window.

## Contract

```ts
get<T>(key: string, options?: { area?: StorageArea }): Promise<T | null>;
set<T>(key: string, value: T, options?: { area?: StorageArea }): Promise<void>;
remove(key: string, options?: { area?: StorageArea }): Promise<void>;
migrate(): Promise<StorageMigrationReport>;

type StorageArea = "sync" | "local";
subscribe(listener: (changes: StorageChanges) => void): () => void;

interface StorageMigrationReport {
  copied: number;
  verified: number;
  removed: number;
  indicators: boolean;
  skipped: string[];
}

interface StorageChange {
  oldValue?: unknown;
  newValue?: unknown;
}

type StorageChanges = Record<string, StorageChange>;
```

- The default area is `local` once `atlas.migration.v1.storage` exists in local;
  before that it is `sync`. The bridge caches the answer and clears the cache
  when the marker changes, so every tab follows.
- `area: "local"` targets `chrome.storage.local`: no per-item cap, 10 MB total,
  raised by the `unlimitedStorage` permission this extension already holds.
- `area: "sync"` is legacy and used only by the migration and its tests.
- Values must be structured-cloneable in either area.
- A missing key resolves to `null`.
- Storage errors reject the caller's promise with the bridge error message.
- Requests are matched by a generated id, so concurrent operations do not
  collide.
- Keys are not namespaced automatically. Atlas callers use the `atlas.` prefix,
  for example `atlas.watchlist.v1.<host>.favorites` or `atlas.indicators.v1`.

## One-click migration

`migrate()` is temporary. It copies every key in `chrome.storage.sync` and the
indicator scripts from `window.localStorage` into local, verifies each copy with a
deep comparison, writes the marker, and then removes the sync originals. If any
copy fails verification, it returns the skipped keys and leaves both the marker
and the sync data untouched.

The temporary **Migration** page in the widget bar calls this once per device.
The page, `migrate()`, and the sync default are removed after every device has
moved; the default then becomes unconditionally local.

## Change subscriptions

`subscribe` returns an unsubscribe function. The listener receives changes from
both `local` and the legacy `sync` area, including writes from this page, other
extension contexts, and the service worker.

- A newly created key has no `oldValue`.
- A removed key has no `newValue`.
- The bridge tags every event with its area; the page callback currently
  receives the combined changes map.
- Subscriptions receive changes after registration only; read the current value
  with `get` on mount.
- The callback receives the whole changes object. Consumers filter for the keys
  they own.
- Changes are pushed by the native `chrome.storage.onChanged` event. There is no
  polling or debounce layer.

## Lifecycle

`StorageApi` installs one shared page-bridge listener in the page. The content
script installs one request listener and one `chrome.storage.onChanged` listener
at `document_start`. Both live for the page lifetime.

## Non-goals

- Syncing between devices. Google Drive is a backup target, not a live peer; see
  [Backup API](backup.md).
- Local caching or synchronous reads.
- An initial snapshot from `subscribe`; callers use `get` first.
- Per-key subscription registration; listeners filter the changes object.
- Encryption or secret storage.
