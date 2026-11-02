# ADR 0004: Read combo and colored lists through the same list path as host lists

- Status: Accepted for PR3 (PR1 implements host lists only)
- Date: 2026-11-02

## Context

Combo lists are Atlas-only views, but they are still lists in the UI: they appear in the switcher, can be favorited, and can be active. Colored lists are host lists, but they were about to grow a separate metadata read. Treating either as a separate collection (`getCombos`, `getComboSymbols`, `getListColor`) forces every consumer to branch and creates multiple read paths for the same question: “what is this list, and what symbols does it show?”

## Decision

`getAllLists()` returns host lists, colored lists, and combo lists in one collection, each with a `kind` and, for a colored list, a `color`. `getList(id)` returns symbols for any list; for a combo it computes the flat deduplicated union, deduplicating raw host symbol IDs before resolution. A colored list is a `kind: "host"` list with `color` set, not a third kind. `getCombo(id)` returns only the combo definition. `getCombos()`, `getComboSymbols()`, and `getListColor()` are not part of the API. Host mutations reject combo IDs. The active list can be an ordinary host list, a colored list, or a combo.

## Consequences

- Consumers treat host lists, colored lists, and combos uniformly for reads.
- Combo symbol computation lives in `getList`; there is no cached copy of a combo’s symbols.
- Color metadata comes from the list summary/snapshot. `getSymbolColor` remains a symbol-level lookup, not a list read.
- Combo definition edits use `createCombo`, `updateCombo`, and `deleteCombo`.
- Switching to a combo leaves the host active list unchanged; switching back to a host list writes the host active list.
- List reads are async because host and storage reads are asynchronous; combo dedup uses raw keys and does not resolve symbols.
