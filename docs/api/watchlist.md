# Watchlist API

Status: **internal v1 (PR1), host reads only**

Code: `src/core/lib/watchlist/watchlist.ts`, `types/watchlist.d.ts`, `types/watchlist-api.d.ts`.

Related: [Widget bar API](widget-bar.md), [Symbols API](symbols.md),
[Atlas architecture](../architecture.md), [Glossary](../../GLOSSARY.md).

## Purpose

The Watchlist API is the global read surface for the Atlas Watchlist. It proxies
the host chart's native watchlist (`IWatchListApi`) and exposes host lists to the
page. It does not own list contents, ids, or active-list state.

PR1 is read-only. Writes, combo definitions, favorites, and color mutations are
PR3/PR4 work and are not exposed by this class yet.

The API is a `Watchlist` class instance at `window.atlasWatchlist`.

## Host assumptions

- The host chart exposes `widget.watchList()` and `IWatchListApi`.
- Host lists use the native format: a flat `string[]` of host symbol IDs, where a
  `###` prefix marks a section divider.
- The host owns list contents, names, order, ids, and persistence.
- If the host API is missing, the Watchlist API stays inert. This is not a
  supported v1 host.

## Contract

| Method              | Behavior                                                                                                       |
| ------------------- | -------------------------------------------------------------------------------------------------------------- |
| `getAllLists()`     | Every host list as a map keyed by list ID string: `{ id, title }`.                                             |
| `getList(id?)`      | A `ListSnapshot`, or `null` if the list does not exist. Omit `id` for the host active list.                    |
| `getPageData()`     | `{ lists, activeId, snapshot }` in one host pass: one `getAllLists`, one `getActiveListId`, one `getList`.     |
| `getActiveListId()` | The host's active list ID as a string, or `null`. It may be a host system list that is not in `getAllLists()`. |
| `setActiveList(id)` | Set the host's active list. The caller re-reads `getPageData()` to confirm the host accepted the switch.       |

```ts
// getAllLists() summary
{ id, title }

// getList() snapshot
{ id, title, symbols: string[] }
```

`getList` returns a snapshot whose `symbols` is the host's stored native array.
If the active host list is outside the custom list map but the host can still
return its symbols, the snapshot title is `Untitled`; if the host cannot return
it, `getList` is `null`.

The active list drives the rows: `getList()` with no ID reads the host active
list. Switching the active list is the only thing the PR1 UI needs to do to
change the symbols.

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

- Reads wait for host attachment. If the host is unsupported, reads return
  `null` or empty.
- The page renders a `no-active` state when lists exist but the host active list
  cannot be resolved.
- The page renders an `error` state when a read fails or the host does not
  confirm a list switch.

## Not in PR1

Host mutations, combo definitions, favorites, color mutations, and event
subscriptions are PR3/PR4 work. They are not methods on the PR1 class and must
not be treated as implemented behavior.

## Delivery

- **PR1**: host list reads, Symbols API, and the symbol-only page.
- **PR2**: Quotes API and quote columns.
- **PR3**: combo lists, favorites, colored-list editing, and the favorites rail.
- **PR4**: add-symbol and settings.
