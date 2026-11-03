# Watchlist state and subscriptions

This document defines the target ownership model for the watchlist UI. It
replaces the current mix of page-level snapshots, per-row symbol/quote state,
and per-row host subscriptions.

## Problem

The watchlist currently has four independent state owners:

1. the host watchlist,
2. `Watchlist.svelte` (`lists`, `activeId`, `symbols`, `sort`),
3. each `WatchlistRow` (`resolved`, `quote`, `logoFailed`),
4. each `SymbolColorRibbon` (`color`, palette state).

Each owner performs its own asynchronous reads. A row remount therefore
discards resolved symbols, quotes, and colors; list changes can trigger full
snapshots; and every ribbon creates four host subscriptions.

## Root causes

- Row-local async state is recreated on every remount.
- Symbol information and quotes have no shared cache.
- `QuotesApi` creates one datafeed subscription per row.
- `SymbolColorRibbon` creates four host subscriptions and one full host-list
  scan per row on every list event.
- `onListChanged` can trigger a full list refresh rather than a delta.
- Row keys include occurrence and section indices, so some list edits remount
  otherwise unchanged rows.
- Active selection is updated by both an optimistic click and unsequenced chart
  events, with matching attempted against several symbol representations.

## Target model

```text
host watchlist
    │  host events
    ▼
WatchlistStore  ← single owner of lists, active list, symbols, favorites/settings
    │
    ├── SymbolCache   (symbol -> SymbolInfo, in-flight dedupe)
    ├── QuoteStore    (ticker -> QuoteData, ref-counted subscription)
    └── row view data (stable identity, resolved/quote/color/selected)
    ▼
WatchlistTable / WatchlistRow / SymbolColorRibbon
```

Rows and ribbons are presentational. They do not subscribe to host watchlist
events or datafeed quotes directly.

## Store ownership

`WatchlistStore` owns:

- `lists: Record<string, ListSummary>`
- `activeId: string | null`
- `symbols: string[]` for the active list
- `favorites: string[]`
- `settings: WatchlistSettings`
- `loading` and `error`
- symbol cache, quote cache, and symbol-color map

It exposes mutations (`setActiveList`, `addSymbol`, `removeSymbol`, `sort`,
`updateCombo`, etc.) and is the only code that writes list state.

## Event policy

Every host event updates only what it affects.

| Event                      | Action                                                                                                                                |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `onListChanged(id)`        | Re-read `getList(id)`, update `lists[id].symbols`. If `id` is the active host list or a member of the active combo, update `symbols`. |
| `onListAdded(id, symbols)` | Fetch the list summary for `id` and insert it. Do not reload active symbols.                                                          |
| `onListRemoved(id)`        | Remove the entry. If it was active or a combo member, reconcile the active list.                                                      |
| `onListRenamed(id, ...)`   | Update the title/color on that entry only.                                                                                            |
| `onActiveListChanged()`    | Re-read the active list id and its symbols only.                                                                                      |
| `onCombosChanged(combos)`  | Replace combo entries and refresh the active combo if it changed.                                                                     |
| favorites/settings changes | Replace the corresponding store field.                                                                                                |

`onListChanged` is the common path and must never call `loadPage()`.

## Subscription lifecycle

Use one `SubscriptionBag` per attached store/page:

- `attach()` is idempotent; it returns early if already attached.
- Every `on…` call adds its cleanup to the bag.
- `dispose()` clears the bag exactly once.
- `watchlist.onListChanged` etc. are subscribed once, never inside row effects.
- The only per-row subscription allowed is a reference-counted quote acquire
  from `QuoteStore`, which internally owns one datafeed subscription per ticker.

## Row data

A row receives one stable snapshot:

```ts
interface WatchlistRowData {
  key: string;
  symbol: string;
  name: string;
  logo: string | null;
  quote: QuoteData | null;
  color: ColorName | null;
  selected: boolean;
}
```

Rows keep only ephemeral UI state (palette open, image failure). They do not
reset resolved/quote/color values on mount.

## Quote cache

`QuoteStore`:

- keeps `SvelteMap<string, QuoteData>` for the session,
- keeps one datafeed subscription per ticker,
- reference-counts acquire/release from rows,
- stops the datafeed subscription at zero references but retains the last
  quote,
- returns the cached quote immediately on remount.

Rows render the cached quote while a re-subscription is in flight. Quote cells
are never cleared just because a component remounted.

## Symbol cache

`SymbolCache`:

- keeps `SvelteMap<string, SymbolInfo | null>`,
- normalizes keys by trimming and lowercasing,
- deduplicates in-flight `resolveSymbol` calls,
- retains resolved data across row remounts and list switches,
- caches a failed lookup as `null` so the row stays on the raw symbol instead of
  retrying and changing after mount,
- is pre-warmed for every non-section symbol before a newly loaded list renders.

## Color cache

Build one `symbol -> color` map from the store's host list summaries whenever
`lists` changes. Watchlist rows and add-symbol search results receive `color` as
data. The controlled `SymbolColorRibbon` does not create per-row host
subscriptions when that prop is supplied; color changes update optimistically and
reconcile through host list events.

## Selection

- The store own the canonical active symbol.
- A click/keyboard selection sets the target symbol and marks it selected
  immediately.
- Chart `onSymbolChanged` events update selection only when they match the
  pending target or when no selection is pending.
- Row selection compares the stable symbol/id, not resolved ticker/name
  variants.

## Row identity

Rows receive stable keys from the store. Do not rebuild keys from the current
array position. Duplicate symbols need an explicit stable occurrence id.
Sections need a stable id, not the current section index.

The current page implementation uses a trimmed, lowercased symbol plus an
occurrence number for row keys, and a section index plus normalized title for
section keys. This keeps rows stable across host casing changes. Extracting the
keys into `WatchlistStore` and assigning persistent section ids remains future
structural work.

## Initial rendering

A newly loaded list resolves every non-section symbol through `SymbolCache`
before the rows are rendered. Failed lookups are cached as `null` and still
render, using the raw symbol; no symbols are filtered out. Rows mount only after
all lookups settle, so the page never paints raw names and then replaces them
with resolved names.

## Implementation order

1. `SubscriptionBag` + `WatchlistStore.attach()` / `dispose()`.
2. `SymbolCache` + row integration.
3. `QuoteStore` + row integration.
4. Store color map + ribbon prop.
5. Targeted `onList*` handlers replacing full reloads where possible.
6. Stable row identities and selection sequencing.
7. List-switch retention/transition and visibility-based quote subscription.

## Implementation status

- [x] Shared `SubscriptionBag` for page host/storage subscriptions.
- [x] Shared resolved-symbol cache with in-flight deduplication and cached
      failures.
- [x] Shared quote cache with reference-counted ticker subscriptions.
- [x] Watchlist rows use the caches instead of owning datafeed subscriptions.
- [x] Targeted host event handlers instead of full reloads for symbol/list changes.
- [x] Shared symbol-color map for watchlist rows and add-symbol results.
- [x] Controlled color ribbon with optimistic updates.
- [x] Initial row rendering waits for every symbol lookup to settle.
- [x] Case-insensitive symbol identity and host-casing preservation.
- [x] Keyboard deletion with Delete/Backspace, including when the chart owns
      focus.
- [ ] Extract the remaining page list state into `WatchlistStore`. The page is currently the single list-state owner; this is a structural extraction, not a flicker fix.
- [ ] Persistent row identities for duplicate symbols and sections. Duplicate
      rows currently use normalized symbol plus occurrence; sections still use
      index plus normalized title.
- [x] Canonical active-symbol selection with pending chart events.
- [ ] List-switch retention and visibility-based quote subscription.
