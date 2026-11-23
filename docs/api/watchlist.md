# Watchlist API

Status: **internal v1**

Code: `src/core/lib/watchlist/watchlist.ts`.

Related: [Storage API](storage.md), [Symbols API](symbols.md),
[Quotes API](quotes.md), [Watchlist state](../architecture/watchlist-state.md),
[Atlas architecture](../architecture.md).

## Purpose

The Watchlist API is the unified data surface for the Atlas Watchlist. It wraps
the host chart's native watchlist and owns Atlas-only combo definitions and
favorite pins. The page consumes the API; it does not branch on whether a list
is a host list or a combo.

The API is a `WatchList` class instance at `window.atlasWatchlist`, injected
once the chart widget is ready.

## Host assumptions

- The host chart exposes `widget.watchList()` and its native watchlist manager.
- Host lists use the native format: a flat `string[]` of host symbol IDs, where a
  `###` prefix marks a section divider.
- The host owns host list contents, names, order, ids, and persistence.
- Combo definitions and favorite pins are Atlas-owned and live in
  `chrome.storage.local`.
- If the host API is missing, reads return `null` or empty and writes are no-ops.

## Unified list reads

```ts
getAllLists(): Promise<Record<string, ListSummary>>;
getList(id: string): Promise<string[] | null>;
getActiveListId(): Promise<string | null>;
setActiveList(id: string): Promise<void>;
```

`getAllLists()` returns host lists and Atlas combos in one map:

```ts
interface ListSummary {
  id: string;
  title: string;
  kind: "host" | "combo";
  symbols?: string[]; // host lists only
  color?: ColorName; // colored host lists only
  memberListIds?: string[]; // combos only
}
```

`getList(id)` is the only symbol read path:

- A host list returns its native symbol array, including `###` section entries.
- A combo reads each member host list and returns the flat, deduplicated union
  of raw host symbol IDs. Section entries are removed. The `WatchList` API keeps
  no symbol snapshot; the rendering layer uses the shared `SymbolCache` described
  below.
- An unknown list returns `null`.

The active list can be a host list or a combo. Selecting a combo is session-local
and leaves the host active list unchanged; after a reload the host active list is
used again.

## Active-list symbol writes

```ts
addSymbol(symbol): Promise<boolean>;
addSymbolToList(listId, symbol): Promise<boolean>;
removeSymbol(symbol): Promise<boolean>;
removeSymbolFromList(listId, symbol): Promise<boolean>;
```

- `addSymbol` and `removeSymbol` operate only on the host active list.
- `addSymbolToList` and `removeSymbolFromList` target a specific host list,
  rejecting combos. For a colored list, adding uses the one-color rule.
- Adding appends the host symbol ID; duplicates return `false`. Duplicate checks
  trim surrounding whitespace and compare case-insensitively.
- Removing finds the matching host entry with the same trimmed, case-insensitive
  identity and removes that exact entry; missing symbols return `false`.
- Combo active lists reject both operations.
- The plus button opens a fixed-size native modal dialog centered over the chart.
  It does not resize with search results or empty states, and result scrolling
  uses hidden scrollbars.
- Search is autocomplete and debounced in the UI.
- Search results select the first row automatically. Up/Down move the active
  result; Enter adds it. Pressing Enter on an already-added result removes it.
- Each result shows the color ribbon at the left edge, then the host logo, short
  symbol, company name, and exchange.
- A result not in the active list shows a plus action. A result already in the
  active list shows a crosshair focus action and a delete action.
- Focus ensures the symbol exists in the active list, closes the dialog, expands
  sections as needed, and scrolls and focuses that row.
- Delete removes the symbol from the active list and leaves the dialog open.
- Adding a result appends only that local row while keeping the dialog open; it
  does not reload the watchlist or recreate existing rows. The added result
  switches to focus/delete actions.
- Removing a result removes only that local row and keeps the dialog open.
- Watchlist rows use stable symbol keys so additions/removals do not recreate
  unrelated row components or their quote subscriptions.
- The plus button is disabled with a read-only explanation when the active list
  is a combo.

## Sections

Host lists may contain flat section dividers. A list entry beginning with `###`
is a section header, not a symbol. A collapsed section hides every following
symbol up to the next section header; expanding it shows those symbols again.
Sections are never nested, the first section starts expanded, and collapse state
is session-only and scoped per list. Atlas does not strip empty section markers;
an empty section remains rendered until it is explicitly deleted. The host may
normalize empty sections when it writes a list. Hovering a section reveals a
delete action; pressing Delete or Backspace while the section is focused does the
same. Deleting a section removes only its `###` marker and leaves its symbols in
place.

## Host list writes

These methods operate on host lists only. Passing a combo ID throws.

| Method                                 | Behavior                                                          |
| -------------------------------------- | ----------------------------------------------------------------- |
| `createList(title, symbols?, listId?)` | Creates a host list and returns its summary.                      |
| `updateList(id, symbols)`              | Replaces the native symbol array.                                 |
| `renameList(id, title)`                | Renames a host list.                                              |
| `deleteList(id)`                       | Deletes a host list.                                              |
| `saveList(list)`                       | Saves a complete host list; returns whether it was newly created. |

## Shared rendering state

The `WatchList` object owns list metadata and active-list symbols. Watchlist rows
and ribbons are presentational and read shared caches instead of starting their
own host subscriptions.

### SymbolCache

Code: `src/core/lib/symbols/symbol-cache.ts`.

```ts
get(symbol: string): SymbolInfo | null;
resolve(symbol: string): Promise<SymbolInfo | null>;
```

- Keys are trimmed and lowercased, so host list events that change only a
  symbol's display casing reuse the same resolved info.
- Concurrent lookups for one symbol share a single host request.
- Successful and failed lookups are cached. A failed lookup resolves to `null`
  and remains a completed outcome so remounted rows do not retry and change
  later.
- The row displays the raw host symbol when resolution failed; it does not drop
  the row.

### QuoteStore

Code: `src/core/lib/quotes/quote-store.ts`.

```ts
get(ticker: string): QuoteData | null;
acquire(ticker: string): () => void;
```

- Quotes are cached by resolved ticker for the session.
- `acquire` starts one datafeed subscription per ticker and reference-counts
  consumers. The returned release function is idempotent.
- Releasing the last consumer stops the datafeed subscription but retains the
  last quote, so a remount paints the previous quote immediately.
- Rows only display successful quotes (`s === "ok"`).

### Subscription lifecycle

`SubscriptionBag` (`src/core/lib/watchlist/subscriptions.ts`) collects the
page's host and storage subscription cleanup functions and releases them exactly
once. `add` is safe after `clear`: a late cleanup is called immediately.

### Initial symbol resolution

When a list is loaded, the page resolves every non-section symbol through
`SymbolCache` and waits for the whole batch to settle before rendering rows.
Successful and failed lookups both count as settled. Failed symbols render with
the raw host ID. No symbols are filtered out. The page shows its existing
loading state until the batch completes, so the UI never paints unresolved rows
and then swaps in resolved names or logos.

### Stable row identity and host casing

- Row keys use the trimmed, lowercased symbol plus an occurrence number for
  duplicates. Section keys use their index plus the normalized title.
- When the host re-reports the same members, the page keeps the casing already
  displayed and ignores a no-op reconciliation. This prevents row remounts,
  logo reloads, and quote subscription churn caused by Dhan changing symbol
  casing after a write.
- Deletion, duplicate checks, and focus checks use the same case-insensitive
  identity, so a host casing change cannot make a visible row undeletable.

## Broker-specific behavior

### Dhan

Dhan does not persist a watchlist replacement made by passing the complete
symbol array to `updateList` in one call. A bulk update can change the chart's
in-memory watchlist while leaving Dhan's persisted watchlist unchanged.

Add symbols one at a time and let each host update complete before sending the
next:

```ts
const current = watchlist.getList(id) ?? [];
watchlist.updateList(id, [...current, symbol]);
```

Do not use `updateList` as a bulk import or restore mechanism for Dhan lists.
Bulk replacement is a host-model operation, not a reliable Dhan persistence
path. The add-symbol UI follows the one-symbol path.

Symbol deletion and column sorting also write a replacement array through the
host API. Apply the change optimistically, then treat the next host list read as
authoritative. If Dhan rejects or reverts that replacement, the UI must reconcile
to the host result rather than pretending the local edit persisted.

## Combos

```ts
getCombo(id): Promise<ComboDefinition | null>;
createCombo(title, memberListIds): Promise<ComboDefinition>;
updateCombo(id, patch): Promise<void>;
deleteCombo(id): Promise<void>;
```

```ts
interface ComboDefinition {
  id: string;
  title: string;
  memberListIds: string[];
}
```

- A combo holds only an ordered set of host list IDs.
- Members must be existing host lists. Nested combos are rejected.
- Combo definitions are stored in `chrome.storage.local`; host symbol contents
  are never copied into storage.
- The active combo can be renamed, re-membered, or deleted from the overflow
  menu. Saving an edit refreshes the combo in place and keeps it active.
- Deleting a combo clears it from the active selection and leaves the host
  active list unchanged.

## Favorites

```ts
getFavorites(): Promise<string[]>;
setFavorites(ids: string[]): Promise<void>;
```

A favorite is a pinned list or combo ID, not a symbol. Favorites are deduplicated
and stored in `chrome.storage.local`. Missing or deleted lists remain stored until
the caller removes them.

The page shows favorites in a horizontal rail below the switcher. Each favorite
is a 22px round chip with no text label. Normal lists show the first grapheme of
the title. Colored lists show their color ribbon in the same 12px content area
instead, so a red or green list cannot be mistaken for a normal list. Unselected
chips use the normal panel background and text colors, with a hover background.
The selected chip uses the theme's foreground as its background and the theme's
background as its content color; it does not use an accent border or accent
text. Each dropdown row has a star toggle.

## Header actions

The `+` action adds a symbol to the active host list. The overflow menu contains:

- `Add new list`: opens a name dialog. Creating the list makes it the active
  watchlist.
- `Add combo list`: opens a dialog with a name field and every host list as an
  optional member. Saving requires a name and at least one member, creates the
  combo, and switches to it.
- `Show columns`: independent Last, Change, Change %, and Turnover check items.
  The settings apply across all watchlists for the host.
- `Rename list` / `Delete list`: shown when the active list is a host list.
  Renaming opens a prefilled name dialog; deleting requires confirmation.
- `Edit combo` / `Delete combo`: shown when the active list is a combo. Editing
  opens the combo dialog with its current name and members selected; deleting
  requires confirmation.

Combo members are host lists only; combos cannot be nested. Newly created combos
are read-only, like existing combos.

## Column sorting

Every visible column header is a sort control. Clicking it sorts the host list by
the current displayed values, toggling ascending and descending on repeated
clicks. This writes the reordered symbol array back through `updateList`; it does
not add, remove, or otherwise change list membership, and the new order persists
with the host list.

- The values are captured once when the header is clicked; later quote ticks do
  not reorder rows underneath the user.
- Sections remain in place and symbols are sorted within each section group.
- Missing values sort to the end.
- Sorting is disabled for read-only combos.
- The color ribbon at the left of the Symbol header sorts by whether symbols are
  colored, without ordering by a specific color. Color membership is read from
  the host's color-named lists. Ascending puts uncolored symbols first, then
  colored symbols; descending reverses the two groups. Symbols within each group
  keep their existing order. A third click restores the original order.
- The gray header ribbon stays hidden until the header is hovered. While a color
  sort is active, a direction arrow remains visible beside it and updates between
  ascending and descending. Sections and the restore behavior are the same as
  for column sorts.
- The arrow indicator is session-only. The host list order is refreshed through
  `onListChanged`.
- Before the first sort, the current order is snapshotted in memory. While that
  snapshot exists, a circular restore control sits at the right edge of the
  header; clicking it writes the snapshot order back and clears the sort.
- The snapshot and restore control are session-only and reset when switching
  lists; they are not stored.

## Symbol context menu

Right-clicking a symbol row opens a TradingView-style menu with:

- `Flag/Unflag SYMBOL` followed by the seven color swatches. The current color
  has a ring.
- `Unflag SYMBOL`: clears the current color.
- `Add SYMBOL to watchlist`: opens a flyout with every host list as a checkbox,
  `Focus`, and `Create new list…`. Checking adds the symbol; unchecking removes
  it. `Create new list…` creates a new list containing the symbol and switches
  to it.
- `Add a section`: opens a section-name dialog and inserts the new `###` section
  immediately below the selected symbol. Available on host lists, including
  colored lists; not on combos.
- `Delete SYMBOL`: removes the symbol from the active list.
- `Add symbol`: opens the add-symbol dialog.

The context menu is not available on read-only combos.

## Symbol row deletion

Hovering a symbol row reveals a trash action. When a row is selected or focused,
pressing Delete or Backspace removes it. This includes the Mac delete key, which
reports `Backspace` rather than `Delete`.

- Deletion is available for host lists, including colored lists, but not for
  read-only combos.
- The selected row is tracked independently from the chart symbol. Clicking or
  keyboard-navigating to a row records that row as the delete target.
- The chart moves focus to the host page body during symbol changes. The page
  listens for Delete/Backspace on its own document and, on a same-origin host,
  on the top document in capture phase. This keeps keyboard deletion working
  when the chart owns focus.
- The handler ignores inputs, textareas, selects, contenteditable elements,
  open dialogs, open menus, and key repeat.
- The host removal matches the stored symbol case-insensitively after trimming.
  The exact host entry is removed; the page does not assume the displayed casing
  still equals the host casing.
- The row is removed locally without reloading the list. The subsequent host
  event is reconciled in place.
- After deleting the selected row, the next visible row below it becomes
  selected and drives the chart. If the deleted row was last, the nearest
  visible row above it is selected instead. This applies to both keyboard
  deletion and the row trash action.
- Selection is cleared only when the deleted row has no remaining visible row,
  or when the active list changes.

## Symbol selection

Clicking a row or moving through rows with the keyboard marks the target row
selected immediately and sets the chart symbol. While that chart switch is
pending, chart `onSymbolChanged` echoes that do not match the target are ignored.
This prevents the selection border from jumping back to the previous symbol
during load.

## Colored lists

A colored list is a normal host list whose title is one of the reserved color
names: `Red`, `Blue`, `Green`, `Yellow`, `Purple`, `Cyan`, `Pink`. Matching is
case-insensitive after trimming. No color map is stored.

```ts
getSymbolColor(symbol): Promise<ColorName | null>;
setSymbolColor(symbol, color): Promise<void>;
getLastColor(): Promise<ColorName | null>;
setLastColor(color): Promise<void>;
```

- `getSymbolColor` scans host lists in palette order and returns the first color
  containing the symbol.
- `setSymbolColor(symbol, color)` removes the symbol from every other colored
  list and adds it to the target. A missing color-named host list is created.
- `setSymbolColor(symbol, null)` removes the symbol from all colored lists.
- `getLastColor` / `setLastColor` persist the last color chosen in the UI. The
  value is host-scoped and stored in local storage.
- The one-color rule is enforced by Atlas. Host-side memberships outside the API
  are not removed on read.

### Color ribbon UI

Each watchlist row has a reusable color ribbon before the symbol:

- The ribbon is always visible, including when the symbol has no color. The
  empty state renders in the muted `--atlas-ribbon-empty` color; it does not
  wait for a row hover or focus.
- When the row provides a `color` prop, the ribbon is controlled: the page's
  shared symbol-color map supplies the color and the ribbon does not create its
  own host/storage subscriptions. The add-symbol results use the same map.
- An uncolored ribbon applies the last-used color on click. If no last color is
  stored, it opens the seven-color palette.
- A colored ribbon clears the color on click.
- Right-click opens the explicit palette, allowing the last-used color to be
  changed.
- Color changes update optimistically; the ribbon reflects the new color before
  the host event completes and reconciles when the host list data arrives.
- The ribbon re-reads its symbol when host list events fire, so additions,
  removals, renames, and list changes update it without polling.

## Events

```ts
onListChanged(listener): () => void;
onActiveListChanged(listener): () => void;
onListAdded(listener): () => void;
onListRemoved(listener): () => void;
onListRenamed(listener): () => void;
onCombosChanged(listener): () => void;
onFavoritesChanged(listener): () => void;
```

- Host events proxy the native watchlist events.
- Combo and favorite events come from the shared Storage API's real-time
  `chrome.storage.local` changes.
- Every event method returns a cleanup function.

The page applies each event only to what it affects:

| Event                      | Page action                                                                                                            |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `onListChanged(id)`        | Re-read `getList(id)`. Refresh the active host list or active combo members; otherwise refresh only that list summary. |
| `onListAdded(id)`          | Refresh list metadata only. The active symbol list is not reloaded.                                                    |
| `onListRemoved(id)`        | Drop that list entry. Re-read the active list only if the removed list was active or a member of the active combo.     |
| `onListRenamed(id, ...)`   | Update that list's title and derived color only.                                                                       |
| `onActiveListChanged()`    | Re-read the active list id and its symbols only; wait for symbol resolution before replacing the rendered rows.        |
| `onCombosChanged(combos)`  | Replace combo entries; refresh the active combo when it is affected.                                                   |
| favorites/settings changes | Replace the corresponding page field.                                                                                  |

`onListChanged` never calls `loadPage()`. Host refreshes preserve existing symbol
casing and are ignored when membership and order are unchanged, so unrelated
rows are not recreated.

## Settings

```ts
interface WatchlistSettings {
  columns: {
    last: boolean;
    change: boolean;
    changePercent: boolean;
    turnover: boolean;
  };
  columnWidths: {
    symbol: number;
    last: number;
    change: number;
    changePercent: number;
    turnover: number;
  };
}

getSettings(): Promise<WatchlistSettings>;
updateSettings(patch): Promise<WatchlistSettings>;
onSettingsChanged(listener): () => void;
```

Settings are Atlas-owned, host-scoped, and stored in `chrome.storage.local`.
`columns` controls the Last, Change, Change %, and Turnover columns independently.
The header overflow menu has a `Show columns` section with a tick for every
visible column; these settings apply to every watchlist for the host, not to an
individual list. Logos are always shown.
Last always uses the normal foreground color. Only Change and Change % use the
positive/negative market colors.

### Halal status dot

Each row shows a small dot after the company name:

- subtle green for halal
- subtle red for non-halal
- gray for unverified, including symbols with no result

The dot is hidden until the row is hovered or selected. It is intentionally
not a persistent column. The Watchlist page requests statuses in bulk for the
visible rows through the Halal Stock API; statuses are not written into the
watchlist itself.

The bottom footer shows the active list's symbol count. Section markers are not
counted; hidden sections and combo members are included in the count.

### Earnings flag

A small red flag appears beside the halal status dot when the symbol has an
earnings event today or within the next seven trading sessions. Trading sessions
are counted Monday through Friday; the flag does not use a market-holiday
calendar. Like the halal dot, it is visible only while the row is hovered or
selected. Hovering the flag or the status dot shows the earnings date in the
tooltip.

`columnWidths` stores the five data-column weight values. The table grid uses
those values as `fr` tracks, so a resize adjusts the boundary between two
adjacent columns and the result scales with the panel. Dragging a column
boundary updates the table immediately but writes the new widths through
`updateSettings` only after a 400ms debounce from the last pointer release.
Pointer movement and scrolling never write to storage. They persist across
reloads. Hidden columns keep their stored widths for when they return.

Column boundaries stay invisible until the header grab area is hovered or
focused. The active boundary then shows a full-height accent guide through the
table; the other boundaries stay hidden.

Turnover is computed in the UI because the host quote API has no turnover field:
`HLC3 × volume / 10,000,000`, where `HLC3 = (high + low + last) / 3`. The value is
shown as a plain number in crores with one decimal. The column header is
`Turnover`.
When the quote's high or low is zero, the resolved symbol's high/low values are
used; the row recomputes turnover whenever a quote or the resolved symbol
changes.

## Storage keys

Watchlist preferences are namespaced per host:

```text
atlas.watchlist.v1.<host>.combos
atlas.watchlist.v1.<host>.favorites
atlas.watchlist.v1.<host>.lastColor
atlas.watchlist.v1.<host>.settings
```

The values are small JSON objects/arrays. Host list contents are never stored.

## Errors

- A failed host read returns `null` or empty.
- A failed symbol resolution is cached as `null`; the row remains with the raw
  host symbol and no quote.
- Removing a symbol that is not present under the same case-insensitive identity
  returns `false`.
- Host mutations with a combo ID throw.
- A combo member must exist in the host list map.
- Storage failures reject the caller promise.

## Delivery

- **PR1**: Watchlist read API, Symbols API, and the base symbol-only UI.
- **PR2**: Quotes API and base quote columns.
- **PR3**: Host list writes, combo definitions, favorites, colored-list APIs,
  host/storage event subscriptions, favorites rail, star toggles, and color
  ribbon UI.
- **PR4**: Symbol search, active-list add/remove, settings API, and plus button
  search panel.
- **PR5**: Watchlist UI matching and interaction polish, including combo
  creation, editing, and deletion UI.
- **PR6**: Shared quote/symbol caches and subscription cleanup, event-level list
  reconciliation, stable row identity and host-casing preservation, pending
  chart-selection sequencing, keyboard deletion (Delete/Backspace), and the
  initial symbol-resolution gate.
