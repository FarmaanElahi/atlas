# ADR 0002: Colored lists are host watchlists named after colors

- Status: Accepted
- Date: 2026-11-02

## Context

The Atlas Watchlist needs colored lists that hold symbols and behave like ordinary watchlists. Combo lists are Atlas-only views, but colored lists are not views: their symbols must persist and participate in the host watchlist. The old architecture stored colors as a per-symbol flag outside the list, which created a second source of truth.

## Decision

A colored list is a normal host watchlist whose title is one of the reserved color names. The v1 palette is `Red`, `Blue`, `Green`, `Yellow`, `Purple`, `Cyan`, `Pink`, matched case-insensitively after trimming. Detection is by title; reads and writes use the list ID. A symbol can belong to at most one colored list. Assigning a new color removes the symbol from the previous colored list before adding it to the new one. Atlas stores no per-list color mapping; the list name is the color.

## Consequences

- Reserved color names are unavailable for ordinary lists. Renaming a list into or out of the reserved set changes whether it is colored.
- The one-color rule is enforced by Atlas. The host's own watchlist UI can still add a symbol to multiple color-named lists; Atlas reads the first color in palette order and ignores the extra memberships.
- Colored list contents live in the host watchlist and are not copied into Atlas storage.
- The color palette is a fixed vocabulary in v1; a user-editable palette is a later change.
