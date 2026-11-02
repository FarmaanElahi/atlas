# ADR 0005: Build the watchlist table without a data-grid library

- Status: Accepted
- Date: 2026-11-02

## Context

The Atlas Watchlist is a table inside a narrow chart iframe. PR1 renders one Symbol column; later PRs add quote columns, combos, colors, sorting, drag order, and context menus. Host lists are tens to low hundreds of rows, and the panel shows roughly 15–20 rows at a time. The table must match the TradingView look, support fixed row heights, keyboard navigation, sections, and lazy logo images.

Three approaches were considered:

- **Custom Svelte components.** Full control of DOM, styling, and keyboard behavior; no dependency; every future feature is ours to build.
- **Headless table library (TanStack Table/Virtual).** Mature row models, sorting, and virtualization; still requires all DOM, styling, and keyboard work; extra dependency and adapter surface for one column.
- **Full data grid (AG Grid, SVAR).** Virtualization, keyboard navigation, sorting, and column features out of the box; heavy bundle, strong visual identity that fights the TradingView look, and licensing/iframe complexity.

## Decision

Build a purpose-built table in Svelte components: `WatchlistTable`, `WatchlistRow`, and `WatchlistSection`. Keep data and state in the page shell. Use fixed row heights and native scrolling, `loading="lazy"` for logos, and arrow/Home/End keyboard navigation in the table. Do not add a data-grid library in PR1.

Revisit virtualization when a host list exceeds roughly 500 rows, or when measured scrolling degrades. At that point add `@tanstack/svelte-virtual` or a small windowing helper, not a full data grid.

## Consequences

- The table owns its DOM, keyboard behavior, and TradingView styling; there is no theme fight.
- Sorting, drag order, column resizing, and virtualization remain our work in later PRs.
- Virtualization is deferred behind a measured threshold; the current 100+ row lists render without it.
- If the feature set grows past the threshold, this ADR is the place to revisit the library decision.
