# Watchlist API

Status: **internal v1 (PR1), host reads only**

Code: `src/core/lib/watchlist/watchlist.ts`, `src/core/lib/find-api.ts`, `types/watchlist.d.ts`.

Related: [Widget bar API](widget-bar.md), [Symbols API](symbols.md), [Atlas architecture](../architecture.md), [Glossary](../../GLOSSARY.md).

## Purpose

The Watchlist API is the global read surface for the Atlas Watchlist. It proxies
the host chart's native watchlist (`IWatchListApi`) and exposes host lists to the
page. It does not own list contents, ids, or active-list state.

PR1 is read-only. Writes, combo definitions, favorites, and color mutations are
PR3/PR4 work and are not part of this class yet. The page is a consumer of the
read API.

The API is a `Watchlist` class instance at `window.atlasWatchlist` — the same
pattern as `window.atlasWidgetBar`. There is no separate interface or facade.
Same-origin frames discover it with `findWatchlist()`, mirroring
`findWidgetBar()`.

Data methods are async because they wait for the host chart to attach. Host calls
are synchronous under the hood. Event methods return host subscriptions.

## Host assumptions

- The host chart exposes `widget.watchList()` and `IWatchListApi`.
- Host lists use the native format: a flat `string[]` of host symbol IDs, where a
  `###` prefix marks a section divider.
- The host owns list contents, names, order, ids, and persistence.
- If the host API is missing, the Watchlist API stays inert. This is not a
  supported v1 host.

## List reads

| Method              | Behavior                                                                                                                                        |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `getAllLists()`     | Every host list as a map keyed by list ID string: `{ id, title, kind: "host", color? }`.                                                        |
| `getList(id?)`      | A `ListSnapshot`, or `null` if the list does not exist. Omit `id` for the host active list. `symbols` is the host's native `string[]`.          |
| `getPageData()`     | `{ lists, activeId, snapshot }` for the page in one host pass: one `getAllLists`, one `getActiveListId`, and one `getList` for the active list. |
| `getActiveListId()` | The host's active list ID as a string, or `null`. It may be a host system list that is not in `getAllLists()`.                                  |
| `setActiveList(id)` | Set the host's active list. The caller re-reads `getPageData()` to confirm the host accepted the switch.                                        |

A colored list is a host list with `color` set. It is not a separate `kind` and
has no separate collection or read method. Ordinary host lists omit `color`.

`getList` returns a snapshot whose `symbols` is the host's stored native array.
If the active host list is outside the custom list map but the host can still
return its symbols, the snapshot title is `Untitled`; if the host cannot return
it, `getList` is `null`.

```ts
// getAllLists() summary
{ id, title, kind: "host", color?: ColorName }

// getList() snapshot
{ id, title, kind: "host", color?: ColorName, symbols: string[] }
```

The active list drives the rows: `getList()` with no ID reads the host active
list. Switching the active list is the only thing the PR1 UI needs to do to
change the symbols.

## Colored lists

A colored list is a normal host watchlist whose title is one of the reserved
color names. It holds symbols and acts as the color tag for them. Detection is
by title. A symbol can belong to at most one colored list.

A colored list is read like any host list: it appears in `getAllLists()` as
`kind: "host"` with `color` set, and `getList(id)` returns its symbols. There is
no separate colored-list collection or read method. The color is derived from
the title, not stored as a separate list kind.

The v1 palette is `Red`, `Blue`, `Green`, `Yellow`, `Purple`, `Cyan`, `Pink`.
Names are canonicalized to that capitalization and matched case-insensitively
after trimming. The palette is fixed in code for v1.

## Events

The API proxies the native granular events: `onListChanged`,
`onActiveListChanged`, `onListAdded`, `onListRemoved`, and `onListRenamed`. There
is no generic `subscribe`; consumers subscribe to the exact event they need.

The PR1 page does not subscribe to host events. It refreshes when the switcher
menu opens and when the user switches lists. Live event-driven refresh is a
later UI concern; the API is ready for it.

## Symbol resolution

Every row is resolved through the global Symbols API (`window.atlasSymbols`),
which wraps the host datafeed's `resolveSymbol`. The display name is
`symbolInfo.name`; the logo comes from the resolved symbol's `logo_urls`; the
quote key is `symbolInfo.ticker` (falling back to `symbolInfo.name` when the host
omits it). Dedup uses raw host symbol IDs, before resolution. The host datafeed
caches resolutions; the Symbols API keeps no second cache.

A failed resolution keeps the raw host symbol as plain text, with no logo and no
quote. It is still one row; it is not dropped or turned into an error state.

## Errors

- Reads wait for host attachment. If the host is unsupported, reads return
  `null` or empty, matching the widget bar's inert behavior.
- The page renders a `no-active` state when lists exist but the host active list
  cannot be resolved.
- The page renders an `error` state when a read fails or the host does not
  confirm a list switch.

## Planned surface (not in PR1)

These are design contracts for later PRs. They are not methods on the PR1
class and must not be treated as implemented behavior.

- **PR4 host mutations**: `updateList`, `createList`, `renameList`,
  `deleteList`, and `saveList`. `createList` is deferred because the host can
  re-key a provisional id asynchronously; PR4 owns that flow.
- **PR3 combo definitions**: `getCombo`, `createCombo`, `updateCombo`, and
  `deleteCombo`. A combo is an Atlas-owned list of member list ids, read through
  the same list snapshot shape once implemented.
- **PR3 favorites**: `getFavorites` and `setFavorites`, backed by
  `chrome.storage.sync`.
- **PR3 symbol colors**: `getSymbolColor` and `setSymbolColor`, backed by the
  colored host lists.

## Delivery

- **PR1**: host list proxy, Symbols API, and the symbol-only page: watchlist
  switcher and Symbol column.
- **PR2**: Quotes API and quote columns.
- **PR3**: combo lists, favorites, colored-list editing, and the favorites rail.
- **PR4**: add-symbol and settings.

## Non-goals for PR1

- Combo, favorite, and color UI.
- Quotes columns (PR2).
- Add-symbol and settings UI (PR4).
- Editing list contents from the Atlas UI.
- Separate combo or colored-list read collections
  (`getCombos`/`getComboSymbols`/`getListColor`).
- An all-lists rail; the rail is favorites only.
- A local fallback for hosts without `IWatchListApi`.
- Atlas-owned list state, aliases, or create-list reconciliation.
