# ChartInk API

Status: **internal v1**

Code:

- `src/core/lib/chartink/chartink.ts` — MAIN-world API and config storage
- `src/core/lib/chartink/parser.ts` — scan page and result normalization
- `src/background/chartink/index.ts` — stateless ChartInk fetcher
- `src/core/pages/chartink/ChartInk.svelte` — page and refresh lifecycle

Related: [Background bridge](background-bridge.md),
[Platform Symbols API](platform-symbols.md), [Watchlist API](watchlist.md),
[Atlas architecture](../architecture.md).

## Purpose

ChartInk is the Atlas page and API that renders saved scans hosted by
[chartink.com](https://chartink.com). ChartInk owns the scan definition,
columns, and result order. Atlas stores only the user's scan references and
their local preferences. It is not a scanner builder.

The tab and page are titled **ChartInk**. The global API is
`window.atlasChartInk`.

## Contract

```ts
interface ExternalScan {
  id: string; // Atlas-owned record id
  type: "chartink"; // source discriminator
  name: string;
  url: string;
  externalId: string; // ChartInk scan id, stored as a string
  slug: string;
  hiddenColumns: string[];
  columnWidths: Record<string, number>;
}

interface ScanColumn {
  key: string;
  label: string;
  kind: "text" | "number" | "percent" | "volume";
}

interface ScanRow {
  key: string;
  platform: PlatformSymbol | null;
  tradingSymbol: string;
  company: string;
  values: Record<string, unknown>;
}

interface ChartInkState {
  scans: ExternalScan[];
  activeScanId: string | null;
  status: "idle" | "loading" | "ready" | "error";
  columns: ScanColumn[];
  rows: ScanRow[];
  updatedAt: number | null;
  error: string | null;
  showOnlyHalal: boolean;
}

interface ShortcutGroup {
  id: string;
  keys: number[]; // 1–9, unique across all groups
}

type ShortcutBindings = Record<string, string>; // key -> host watchlist id
```

```ts
class ChartInkApi {
  readonly ready: Promise<void>;

  getState(): ChartInkState;
  getScans(): ExternalScan[];
  getActiveScan(): ExternalScan | null;
  getShortcutGroups(): ShortcutGroup[];
  getShortcutBindings(): ShortcutBindings;
  subscribe(listener: (state: ChartInkState) => void): () => void;

  addScan(input: { name: string; url: string }): Promise<ExternalScan>;
  renameScan(id: string, name: string): Promise<void>;
  removeScan(id: string): Promise<void>;
  setActiveScan(id: string): Promise<void>;
  refresh(): Promise<ChartInkState>;
  setColumnVisibility(key: string, visible: boolean): Promise<void>;
  setColumnWidths(widths: Record<string, number>): Promise<void>;
  setShowOnlyHalal(value: boolean): Promise<void>;

  saveShortcutConfiguration(groups: ShortcutGroup[], bindings: ShortcutBindings): Promise<void>;
  toggleShortcut(key: number, hostSymbol: string): Promise<ShortcutToggleResult>;
}
```

`addScan` validates the URL by running the scan before saving. The ChartInk
external id must be unique. A successful add makes the new scan active and
applies the validation snapshot. `setActiveScan` clears the current rows;
the page immediately runs the new scan. `refresh` replaces the rows with one
new ChartInk snapshot.

## What is stored

| Key                                         | Scope  | Contents                                   |
| ------------------------------------------- | ------ | ------------------------------------------ |
| `atlas.chartink.v1.scans`                   | global | `ExternalScan[]`, including hidden columns |
| `atlas.chartink.v1.activeScan`              | global | Active scan record id                      |
| `atlas.chartink.v1.shortcutGroups`          | global | Shortcut group ids and their number keys   |
| `atlas.chartink.v1.shortcutBindings.<host>` | host   | Number key → host watchlist id             |
| `atlas.chartink.v1.showOnlyHalal`           | global | Halal result filter on/off                 |

Scan definitions and scan results are never stored. `ChartInkState` holds the
last snapshot in memory only, and a page reload starts with no rows until the
active scan runs.

## ChartInk source flow

ChartInk has no public scan API, so the service worker performs two requests:

1. `GET https://chartink.com/screener/<slug>`.
2. Read the embedded `scan-json` payload and the `csrf-token` meta tag.
3. `POST https://chartink.com/screener/process` with the scan query (or its
   run token when the scan hides filters) and the CSRF token.
4. Normalize the response rows and columns and return them to the page.

The service worker is stateless. It has no cache, alarm, or result storage.
It uses `credentials: "include"` and the `https://chartink.com/*` host
permission, so public scans work with an anonymous ChartInk session and private
scans work when the browser already has the user's ChartInk session. No cookie
UI is exposed.

Only `https://chartink.com/screener/<slug>` links are accepted. ChartInk
watchlists and other page types are out of scope for v1.

## Columns and rows

- ChartInk response keys define the columns and their order.
- `sr`, `name`, `nsecode`, `bsecode`, and `group` are identity fields, not
  columns. Conditional-filter color keys are also excluded.
- `nsecode` becomes `{ exchange: "NSE", tradingSymbol }`. Rows without an NSE
  code remain visible but have `platform: null`; chart and watchlist actions
  are disabled. There is no BSE fallback in v1.
- Values are displayed exactly as ChartInk returns them. Atlas does not replace
  system-defined values or write columns back to ChartInk.
- Column visibility and widths are local to the saved scan. Drag the divider
  handle in the header to resize neighboring columns. Sorting is local and
  resets to ChartInk response order when the scan is switched or re-added.

## Page behavior

- The page uses a Watchlist-style header switcher, add button, refresh button,
  and overflow menu.
- Add scan asks for a name and a ChartInk link, validates by running it, and
  keeps the dialog open on failure.
- Rename and delete affect only the Atlas saved reference. The ChartInk scan is
  untouched.
- Each result row is a normal, single-line row using the same row rhythm as
  Earnings; the ticker is visible and the full company name is the row tooltip.
  Rows do not expand. Clicking a row resolves the NSE symbol through Platform
  Symbols and sets the chart symbol. Arrow keys, Home, and End move row focus
  and switch the chart symbol, matching the Watchlist and Earnings tables.
- A small dot appears after the ticker. It is subtle green for halal, subtle
  red for non-halal, and gray for unverified or missing results, but only while
  the row is hovered or selected.
- A small red earnings flag appears beside that dot when the symbol has an
  event today or within the next seven trading sessions. Sessions are counted
  Monday through Friday without a market-holiday calendar. The flag is also
  hover/selection-only; its tooltip and the status-dot tooltip show the
  earnings date.
- The result table scrolls without visible scrollbars. A pinned footer at the
  bottom of the page shows the current result count and a live “Refresh in Ns”
  countdown; it does not scroll with the rows.
- Number keys `1`–`9` apply the shortcut group for that key to the focused
  result row. If no row is focused, the first visible result row is focused and
  used.
- The active result table refreshes every 60 seconds while the ChartInk page is
  active and the browser tab is visible. The footer counts down to the next
  refresh. Hidden pages and hidden browser tabs stop the timer; there is no
  service-worker alarm. Manual refresh is always available.
- A failed refresh keeps the last rendered rows and shows an inline error. A
  first-load failure shows a full error state with Retry. Auto-refresh pauses
  after a failure and resumes after a successful manual retry. Auth failures
  surface “Open ChartInk and sign in, then retry.”
- A request already in flight is not duplicated by the refresh timer.

## Halal filter

“Show only halal” lives in the ChartInk overflow menu. It is off by default,
stored globally, and applied to the current ChartInk snapshot in the page. The
ChartInk query itself is unchanged.

- Confirmed non-halal rows are hidden.
- Halal and unverified rows are shown.
- Rows without an NSE symbol are shown because they cannot be checked.
- Rows whose lookup is still running are hidden until the result arrives.
- If the lookup finishes without a result, the row is shown.
- While rows are hidden, the footer reads “X of Y stocks”.
- Turning the filter off restores every row.

## Shortcut groups

A shortcut group is an exclusivity layer over number keys, not a watchlist.

- Groups are global; key → watchlist bindings are per host.
- The user creates groups in the ChartInk overflow menu. There is no default
  group. Without groups, number keys do nothing.
- A group owns one or more keys. A key belongs to one group. A host watchlist
  can be mapped once.
- Combos and colored host lists are not offered as shortcut targets.
- Pressing a mapped key adds the symbol to that key's watchlist when it is not
  in any member watchlist.
- Pressing the key for the symbol's current member watchlist removes it.
- Pressing another member key removes the symbol from the previous member
  watchlist and adds it to the target.
- If the symbol is in multiple member watchlists, the first press normalizes it
  to the target; a second press removes it.
- Groups are independent. A symbol may have one member watchlist in each group;
  changing one group does not touch another.
- A successful change shows a bottom toast: added, removed, or moved between
  list titles.

## Failure states

- Invalid or non-ChartInk link: add-scan dialog stays open and saves nothing.
- Duplicate scan URL or external id: add-scan dialog stays open.
- Deleted/private scan or expired session: actionable error; Retry remains
  available.
- Empty result: valid empty table, not an error.
- Resolve failure for a scan row: row remains visible, but chart/watchlist
  actions report that the symbol is unavailable.

## Non-goals

- Building or editing ChartInk scans.
- Persisting or caching scan results.
- ChartInk watchlist pages as a second source.
- BSE-only symbol translation.
- Auto-writing sort or column changes to ChartInk.
