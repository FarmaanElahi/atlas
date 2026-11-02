# PR1 root-cause notes

This records the structural problems behind the repeated review findings. The
fix is scope and state-flow, not another round of local patches.

## Larger problems

1. **PR1 implements future API surface.**
   The page is read-only, but the Watchlist class exposed writes, combos,
   favorites, colors, and `createList` reconciliation. None of it had a PR1
   caller. The host's asynchronous `createList` re-key then forced alias maps,
   provisional ids, event correlation, and a microtask. Those were symptoms of
   implementing PR4 behavior before PR4.

2. **Host reads and Atlas-owned state were mixed in one class.**
   `activeComboId` and the create-list aliases were Atlas state stored inside a
   host proxy. That made an external host active-list change, or a host re-key,
   look like a concurrency bug in the read API. PR1 has no Atlas-owned list
   state. The host is the source of truth.

3. **The page rebuilt row state imperatively from several paths.**
   `loadPage`, `loadActive`, and `toggleSection` each rebuilt rows. That caused
   repeated resolution, flicker, stale resolved values, collapse leakage, and
   duplicate status/error paths. Rows should be derived from the snapshot, the
   collapse set, and a per-snapshot resolution map; there should be one load
   path.

4. **Docs and PR claims described planned behavior as current behavior.**
   Combos, writes, favorites, colors, and create-list reconciliation were
   documented as part of PR1, so the review correctly tested them. Planned
   features belong in a future section, not in the PR1 contract.

5. **The host boundary was implicit and repeated.**
   Host calls were spread through the class and the page. The read API should
   be a thin set of direct host reads and event proxies; no reconciliation, no
   cache, no timers, no synthetic state.

## PR1 decisions

- The runtime Watchlist API is read-only plus `setActiveList` for the switcher:
  `getAllLists`, `getActiveListId`, `getList`, `getPageData`,
  `setActiveList`, and the native event proxies.
- Writes, `createList`, combos, favorites, and colors are not exposed in PR1.
  Their contracts remain design notes for PR3/PR4 and must not be claimed as
  implemented. Symbol search remains a simple unsupported PR4 stub on the
  Symbols API; it has no PR1 caller.
- `Watchlist` holds no aliases, combo map, or Atlas active-list state.
- The page has one load path (`getPageData`). Switching a list sets the host
  active list and reloads the page data. Rows and status are derived.
- Resolution is a per-snapshot UI map, populated once per unresolved symbol and
  cleared on a list change. It is not an application-wide cache.

## What this removes

- The `createList` microtask, alias map, provisional-id reconciliation, and
  `onListAdded` listener lifecycle.
- Combo scaffolding and `activeComboId`, including the host active-list
  subscription that existed only to clear it.
- The duplicate `loadActive` path and manual row rebuilding on section toggle.
- The dead UnsupportedError surface on the Watchlist class.
