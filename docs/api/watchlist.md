# Watchlist API

Status: **internal v1 (PR1), host reads only**

Code: `src/core/lib/watchlist/watchlist.ts`.

Related: [Widget bar API](widget-bar.md), [Symbols API](symbols.md),
[Atlas architecture](../architecture.md), [Glossary](../../GLOSSARY.md).

## Purpose

The Watchlist API is the global read surface for the Atlas Watchlist. It proxies
the host chart's native watchlist (`IWatchListApi`) and exposes host lists to API
consumers. It does not own list contents, ids, or active-list state.

PR1 is read-only. Writes, combo definitions, favorites, and color mutations are
PR3/PR4 work and are not exposed by this class yet.

The API is a `WatchList` class instance at `window.atlasWatchlist`, injected
once the chart widget is ready.

## Host assumptions

- The host chart exposes `widget.watchList()` and `IWatchListApi`.
- Host lists use the native format: a flat `string[]` of host symbol IDs, where a
  `###` prefix marks a section divider.
- The host owns list contents, names, order, ids, and persistence.
- If the host API is missing, the Watchlist API stays inert. This is not a
  supported v1 host.

## Contract

| Method              | Behavior                                                                                                     |
| ------------------- | ------------------------------------------------------------------------------------------------------------ |
| `getAllLists()`     | The host's list map, keyed by list ID string. Each value is the host list object with its title and symbols. |
| `getList(id)`       | The host's stored native `string[]` for that list, or `null`.                                                |
| `getActiveListId()` | The host's active list ID, or `null`. It may be a host system list that is not in `getAllLists()`.           |
| `setActiveList(id)` | Set the host's active list. The caller re-reads `getActiveListId()` and `getList()` to confirm the switch.   |

```ts
// getAllLists()
{ [id: string]: { title?: string; symbols?: string[] } }

// getList(id)
string[] | null
```

A consumer reads the list map, the host active ID, and the active list's
symbols. It does not merge them into a snapshot or normalize host values.

## Symbol resolution

Every row is resolved through the global Symbols API (`window.atlasSymbols`),
which wraps the host datafeed's `resolveSymbol`. The display name is
`symbolInfo.name`; the logo comes from the resolved symbol's `logo_urls`; the
quote key is `symbolInfo.ticker` (falling back to `symbolInfo.name` when the host
omits it). Each row resolves its own raw host symbol. The host datafeed caches
and batches resolutions; the Symbols API keeps no second cache.

A failed resolution keeps the raw host symbol as plain text, with no logo and no
quote. It is still one row; it is not dropped or turned into an error state.

## Errors

- If the host is unsupported, reads return `null` or empty.
- A consumer renders a `no-active` state when lists exist but the host has no
  active list.
- A consumer renders an `error` state when a read fails or the host does not
  confirm a list switch.

## Not in PR1

Host mutations, combo definitions, favorites, color mutations, and event
subscriptions are PR3/PR4 work. They are not methods on the PR1 class and must
not be treated as implemented behavior.

## Delivery

- **PR1**: Watchlist read API, Symbols API, and the base symbol-only watchlist UI (switcher, table, rows, sections).
- **PR2**: Quotes API.
- **PR3**: combo, favorite, and colored-list APIs.
- **PR4**: add-symbol and settings APIs.
- **PR5**: watchlist UI matching and the full UI: pixel-level styling, quote columns, header actions, and interaction polish.
