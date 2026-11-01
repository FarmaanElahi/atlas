# ADR 0001: Store Atlas watchlist preferences in chrome.storage.sync

- Status: Accepted
- Date: 2026-11-02

## Context

The Atlas Watchlist needs to persist data the host watchlist does not own: combo list definitions, favorite pins, and color preferences. Host list contents stay in the host watchlist and must not be copied into a second store. Atlas-owned data must survive clearing the broker's site data and should follow the user across Chrome profiles where sync is enabled.

## Decision

Atlas-owned watchlist data is stored in `chrome.storage.sync`, accessed through a content-script bridge. Keys are namespaced per host because combo members and favorites reference host list IDs, and color preferences are host-specific. Host list contents are never copied into this store. The store is implemented in PR3, the first PR that persists Atlas-owned data; PR1 defines the API surface only.

## Consequences

- Watchlist preferences follow the user across devices signed into Chrome.
- Chrome's `storage.sync` quotas apply: 100 KB total, 8 KB per item, and 512 items. Combo definitions, favorite pins, and color preferences must stay small.
- Sync conflicts are last-write-wins in v1; there is no merge protocol.
- The content-script bridge is new infrastructure and should be reusable by other Atlas features.
- Clearing broker site data does not remove Atlas preferences.
