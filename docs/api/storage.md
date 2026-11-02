# Storage API

Status: **internal v1**

Code:

- `src/core/lib/storage/storage.ts` — MAIN-world client at `window.atlasStorage`
- `src/core/lib/storage/protocol.ts` — message contract
- `src/content/storage/storage-bridge.ts` — isolated-world `chrome.storage.sync` bridge
- `public/manifest.json` — `storage` permission

Related: [Atlas architecture](../architecture.md).

## Purpose

The Storage API is a small key-value layer over `chrome.storage.sync`. It is the
shared persistence primitive for Atlas-owned state such as watchlist
preferences and favorites.

## Why a bridge

Atlas runs in two worlds:

- `main.js` is in the page's MAIN world so it can capture and use the
  TradingView widget.
- `content.js` is a normal isolated content script.

MAIN-world scripts cannot use extension APIs: `chrome.storage` is undefined in
that world. The isolated content script can use `chrome.storage.sync` after the
extension declares the `storage` permission.

The two worlds communicate through `window.postMessage`:

```text
window.atlasStorage
  → atlas:storage:request
  → content script
  → chrome.storage.sync
  → atlas:storage:response
  → caller promise
```

No background service worker is needed. There is no host-page bridge to the
extension; `postMessage` stays inside the same top-level window.

## Contract

```ts
get<T>(key: string): Promise<T | null>;
set<T>(key: string, value: T): Promise<void>;
remove(key: string): Promise<void>;
```

- `chrome.storage.sync` values must be structured-cloneable and follow the
  extension sync quota limits.
- A missing key resolves to `null`.
- Storage errors reject the caller's promise with the bridge error message.
- Requests are matched by a generated id, so concurrent operations do not
  collide.
- Keys are not namespaced automatically. Atlas callers use the `atlas.` prefix,
  for example `atlas.favorites.v1` or `atlas.indicators.v1`.

## Lifecycle

`StorageApi` installs one `message` listener in the page. The content script
installs one request listener at `document_start`. Both live for the page
lifetime.

## Non-goals

- Local caching or synchronous reads.
- Change notifications across pages/tabs.
- Encryption or secret storage.
- The indicator store migration; indicators still use their interim
  `localStorage` adapter.
