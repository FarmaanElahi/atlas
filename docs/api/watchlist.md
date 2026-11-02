# Watchlist API

Status: **internal v1 (PR1)**

Code: `src/core/lib/watchlist/watchlist.ts`, `src/core/lib/find-api.ts`, `src/core/lib/unsupported-error.ts`, `types/watchlist.d.ts`.

Related: [Widget bar API](widget-bar.md), [Symbols API](symbols.md), [Atlas architecture](../architecture.md), [Glossary](../../GLOSSARY.md).

## Purpose

The Watchlist API is the global data surface for the Atlas Watchlist. It proxies the host chart's native watchlist (`IWatchListApi`) and owns the Atlas-only layers: combo lists, favorite pins, and colored-list tagging.

A host list and a combo list are both **lists**. Reads use one path and do not branch on the type. The page UI is a consumer.

The API is a `Watchlist` class instance at `window.atlasWatchlist` — the same pattern as `window.atlasWidgetBar`. There is no separate interface or facade. Same-origin frames discover it with `findWatchlist()`, mirroring `findWidgetBar()`.

Data methods are async. Host calls are synchronous under the hood; Atlas storage and combo computation are async. Event methods return host subscriptions.

## Host assumptions

- The host chart exposes `widget.watchList()` and `IWatchListApi`.
- Host lists use the native format: a flat `string[]` of host symbol IDs, where a `###` prefix marks a section divider.
- The host owns ordinary and colored list contents, names, order, and persistence.
- Atlas owns combo definitions, favorite pins, and color handling.
- If the host API is missing, the Watchlist API stays inert. This is not a supported v1 host.

## List reads

| Method              | Behavior                                                                                                                                                                                        |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `getAllLists()`     | Every list, host and combo, as a map keyed by list ID string: `{ id, title, kind, color?, memberListIds? }`.                                                                                    |
| `getList(id?)`      | A `ListSnapshot`, or `null` if the list does not exist. Omit `id` for the active list. A host list snapshot's `symbols` is its native `string[]`; a combo computes the flat deduplicated union. |
| `getPageData()`     | `{ lists, activeId, snapshot }` for the page in one host pass.                                                                                                                                  |
| `getActiveListId()` | The host's active list ID as a string, or `null`. It may be a host system list that is not in `getAllLists()`.                                                                                  |
| `setActiveList(id)` | Switch the active list. A host list also updates the host active list; a combo is Atlas-only and leaves the host active list unchanged.                                                         |

A combo list appears in `getAllLists()` like any other list. There is no separate `getCombos()` collection and no `getComboSymbols()`: filter `getAllLists()` by `kind` when you need only combos, and call `getList(id)` for symbols.

A colored list is a host list with `color` set. It is not a separate `kind` and has no separate collection or read method. Ordinary host lists omit `color`.

`getList` checks `kind`. A host list — colored or not — returns a snapshot whose `symbols` is its stored native array. A combo walks its member lists, unions their symbols, and drops duplicate raw host symbol IDs before resolution. The combo result is flat: no sections, no grouping. If the active host list is outside the custom list map but the host can still return its symbols, the snapshot title is `Untitled`; if the host cannot return it, `getList` is `null`.

```ts
// getAllLists() summary
{ id, title, kind: "host" | "combo", color?: ColorName, memberListIds?: string[] }

// getList() snapshot
{ id, title, kind, color?: ColorName, symbols: string[], memberListIds?: string[] }
```

The active list drives the rows: `getList()` with no ID reads the active list, whether it is an ordinary host list, a colored list, or a combo. Switching the active list is the only thing the UI needs to do to change the symbols.

## Host mutations

These methods apply to host lists only. Passing a combo ID throws.

| Method                                  | Notes                                                                                                                                                                                                                 |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `updateList(id, symbols)`               | Raw native format                                                                                                                                                                                                     |
| `createList(title?, symbols?, listId?)` | Creates a host list; the host supports a custom `listId`. The provisional snapshot is returned immediately; the API reconciles a host re-key in the background, so the provisional id remains usable through the API. |
| `renameList(id, title)`                 |                                                                                                                                                                                                                       |
| `deleteList(id)`                        |                                                                                                                                                                                                                       |
| `saveList(list)`                        |                                                                                                                                                                                                                       |

PR1 implements all of them; the UI stays read-only until editing lands. Combo definitions use the methods below, not these.

## Combo definitions

A combo list is an Atlas-only saved view. It holds no symbols of its own; it is an ordered set of member list IDs. It is read through `getList(id)` like any other list. No nested combos.

| Method                              | Status                                   |
| ----------------------------------- | ---------------------------------------- |
| `getCombo(id)`                      | Returns the stored definition, or `null` |
| `createCombo(title, memberListIds)` | Unsupported until PR3                    |
| `updateCombo(id, patch)`            | Unsupported until PR3                    |
| `deleteCombo(id)`                   | Unsupported until PR3                    |

`getCombo(id)` returns the definition `{ id, title, memberListIds }`, not symbols. Combo definitions live in `chrome.storage.sync` in PR3. A combo view is read-only: no add, remove, or reorder of symbols. Color tagging is allowed because it edits a colored list, not the combo.

## Favorites

A favorite is a pinned reference to a list or combo, shown in the vertical favorites rail on the left, below the watchlist switcher. The rail shows favorites only and is hidden when there are no favorites.

| Method              | Status                |
| ------------------- | --------------------- |
| `getFavorites()`    | Unsupported until PR3 |
| `setFavorites(ids)` | Unsupported until PR3 |

Favorites are list/combo IDs and live in `chrome.storage.sync` in PR3. The rail resolves their titles through `getAllLists()`.

## Colored lists

A colored list is a normal host watchlist whose title is one of the reserved color names. It holds symbols and acts as the color tag for them. Detection is by title; reads and writes use the list ID. A symbol can belong to at most one colored list. Combos cannot be colored lists.

A colored list is read like any host list: it appears in `getAllLists()` as `kind: "host"` with `color` set, and `getList(id)` returns its symbols. There is no separate colored-list collection or read method. The color is derived from the title, not stored as a separate list kind.

The v1 palette is `Red`, `Blue`, `Green`, `Yellow`, `Purple`, `Cyan`, `Pink`. Names are canonicalized to that capitalization and matched case-insensitively after trimming. The palette is fixed in code for v1; a stored, user-editable palette is a later change.

| Method                          | Status                |
| ------------------------------- | --------------------- |
| `getSymbolColor(symbol)`        | Unsupported until PR3 |
| `setSymbolColor(symbol, color)` | Unsupported until PR3 |

`getSymbolColor` is a symbol-level lookup; it does not read a list. `setSymbolColor` moves the symbol to the named colored list, removing it from the previous colored list first.

If the host UI leaves a symbol in more than one color-named list, Atlas uses the first color in palette order and ignores the extra memberships. Atlas does not remove them on read.

## Events

The API proxies the native granular events: `onListChanged`, `onActiveListChanged`, `onListAdded`, `onListRemoved`, and `onListRenamed`. There is no generic `subscribe`; consumers subscribe to the exact event they need.

The PR1 page does not subscribe to host events. It refreshes when the switcher menu opens and when the user switches lists. Live event-driven refresh is a later UI concern; the API is ready for it.

## Symbol resolution

Every row is resolved through the global Symbols API (`window.atlasSymbols`), which wraps the host datafeed's `resolveSymbol`. The display name is `symbolInfo.name`; the logo comes from the resolved symbol's `logo_urls`; the quote key is `symbolInfo.ticker` (falling back to `symbolInfo.name` when the host omits it). List and combo dedup use raw host symbol IDs, before resolution. The host datafeed caches resolutions; the Symbols API keeps no second cache.

A failed resolution keeps the raw host symbol as plain text, with no logo and no quote. It is still one row; it is not dropped or turned into an error state.

The Symbols API is shared by the Watchlist, Quotes (PR2), and Search (PR4).

## Errors

- Unsupported Atlas methods throw `UnsupportedError` until PR3.
- Passing a combo ID to a host mutation throws.
- Reads wait for host attachment. If the host is unsupported, reads return `null` or empty and writes are no-ops, matching the widget bar's inert behavior.

## Delivery

- **PR1**: native list proxy, Symbols API, and the symbol-only page: watchlist switcher and Symbol column. The favorites rail lands in PR3.
- **PR2**: Quotes API and quote columns.
- **PR3**: combo lists, favorites, colored lists, and the favorites rail content.
- **PR4**: add-symbol and settings.

## Non-goals for PR1

- Combo, favorite, and color UI.
- Quotes columns (PR2).
- Add-symbol and settings UI (PR4).
- Editing list contents from the Atlas UI.
- Separate combo or colored-list read collections (`getCombos`/`getComboSymbols`/`getListColor`).
- An all-lists rail; the rail is favorites only.
- A local fallback for hosts without `IWatchListApi`.
