# Indicators API

Status: **internal v1**

Code:

- `src/core/lib/indicator/store.ts`
- `src/core/lib/indicator/compile.ts`
- `src/core/lib/indicator/inject.ts`
- `src/core/lib/indicator/label-source.ts`
- `src/core/lib/indicator/label-geometry.ts`
- `src/core/pages/indicators/Indicators.svelte`
- `src/core/components/ui/ui.css`
- `src/main/index.ts`

Related: [Atlas architecture](../architecture.md), [Widget bar API](widget-bar.md).

## Purpose

The Indicators API lets a user write a Pine JS indicator in the Atlas Indicators page, persist it,
and register it with the host chart through the chart's custom-indicators getter. Saving does not add
the indicator to a chart. It appears in the host Indicators dialog; a study already in the chart's
saved layout restores on the next load.

The API is internal. There is no `window.atlasIndicators` facade and no public versioning.

## Contract

### Indicator script

```ts
interface IndicatorScript {
  /** Internal, stable script id. Never used as the chart's study identity. */
  id: string;
  /** Unique display name in the Indicators page. Immutable after the first save. */
  name: string;
  /** One createStudy(PineJS) function definition. */
  source: string;
  enabled: boolean;
  updatedAt: number;
}
```

- `id` is generated with `crypto.randomUUID()` for every New.
- `name` is chosen on first save and cannot change. To use a different name, create a new script.
- `source` is the indicator. It contains the study's `metainfo`, including its user-authored
  `metainfo.id`, name, and description.
- `enabled` controls whether the script is registered. Disabled scripts stay stored.
- `updatedAt` is the last save time.

### Indicator store

```ts
interface IndicatorStore {
  getAll(): Promise<IndicatorScript[]>;
  save(script: IndicatorScript): Promise<void>;
  delete(id: string): Promise<void>;
}
```

The store API is asynchronous even though the interim adapter is `localStorage`. The shared
[Storage API](storage.md) now provides the `chrome.storage.sync` backend; the indicator store still
needs to migrate to it without changing the editor or injector.

The interim adapter stores one JSON array under `atlas.indicators.v1`. A corrupt or unreadable store
returns an empty list and logs; the chart still starts with the host's indicators. There is no
compile-result store.

### Study factory

The source is exactly one `createStudy(PineJS)` function definition. Atlas evaluates that definition
as an expression and calls it with the chart's PineJS runtime:

```js
const createStudy = new Function(`return (\n${source}\n)`)();
const study = createStudy(PineJS);
```

The `return (...)` is the evaluation wrapper, not part of the user's code. The function's own return
is the study object; the injector does not hand the function itself to the chart. No `"use strict"`
directive and no `typeof` guard are injected.

A study must carry `metainfo.id` and an own `constructor`. A script that throws, returns a non-study,
or lacks either is skipped and logged.

## Usage

### Create and save

1. Open the Indicators page.
2. Click New. Atlas creates a fresh draft: a new script id, a new study id in the template, a unique
   `Untitled script <n>` name, and a reinitialized template. The editor is replaced with that
   template; the previous draft remains in the script list.
3. Edit the source and choose a unique name.
4. Click Save or press `Mod-s`.
5. The script is persisted and the name locks.
6. The current broker tab reloads.
7. The getter runs again. The new indicator appears in the host Indicators dialog. It is not added
   to the chart.

### Edit

Select a saved script, edit the source, and save. The current tab reloads. A study already on the
chart restores with the new code; otherwise the next add from the dialog uses the new code.

Changing `metainfo.name`, `metainfo.description`, or `metainfo.id` after the study is on a chart can
make the chart drop it from the saved layout. The edit still saves; the identity is the user's
responsibility.

### Enable and disable

The enabled flag is saved with the script. Enabled scripts are compiled and registered; disabled
scripts are stored but not returned by the getter. A disabled indicator already on a chart becomes a
failed study after reload.

### Delete

Delete asks for confirmation, removes the script, and reloads the current tab. A deleted indicator
already on a chart becomes a failed study. Atlas does not remove it from the layout.

### Refresh

On every chart load the getter returns every enabled script. A study already in the chart's saved
layout restores automatically. A study not in the layout is only listed in the dialog.

### Unsaved changes

Edits are kept per script in memory. Switching scripts preserves the draft. Collapsing the widget bar
preserves it. A full tab reload discards it. There is no discard prompt. Save and `Mod-s` are the
only writes.

## Host assumptions

- The chart is constructed from `TradingView.widget`; Atlas sees its options before construction
  through `onBeforeWidgetConstruct`.
- The chart exposes `custom_indicators_getter`, `getCustomIndicators`, or both.
- The chart restores studies from a saved layout and identifies them through the study's metainfo.
- The chart can re-run the getter on a page reload.
- The Indicators page mounts in the first host widget bar; multiple chart instances are out of scope.
- The chart's own indicators must keep working; Atlas always chains, never replaces.

## Boot and inject

`src/main/index.ts` calls `installIndicatorInjection()` before `bootstrapTradingView()`.

For each widget construction, Atlas:

1. Reads the host's existing `custom_indicators_getter` or `getCustomIndicators`.
2. Replaces both option names with a chained getter.
3. On each getter call, awaits the host getter and collects its studies.
4. Awaits the store, compiles every enabled script, and appends the studies Atlas can build.
5. Returns the host's studies followed by Atlas's studies.

If the host getter throws, Atlas still returns its own studies. If the store cannot be read, Atlas
returns the host's studies only. The getter is installed on every widget the capture sees; the
Indicators page remains mounted once in the first widget bar.

## Registration

- Every enabled script is compiled.
- Disabled scripts are skipped.
- A duplicate study ID in one pass is skipped and logged.
- A malformed study is skipped and logged.
- Atlas does not validate scripts for the user and does not show compile results, error badges, or
  toasts. The chart is the source of truth.
- Scripts are compiled when the getter runs; there is no cache.

## Indicators page

- Page id `indicators`, label "Indicators", component
  `src/core/pages/indicators/Indicators.svelte`.
- The page follows the Pine Editor layout: a panel header ("Pine JS"), a script title row, the code
  area, and a bottom status bar.
- The title row contains the script name dropdown, a play button that reloads the chart, and the Save
  button.
- The script menu contains Save script, an Enabled checkbox, Delete script, New script, and the list
  of scripts. The panel header also has a New script button.
- The title is an editable input only for an unsaved draft. A saved script shows a locked title.
  Duplicate names are rejected at first save.
- The editor is CodeMirror 6 with JavaScript highlighting and a `Mod-s` save keybinding. Its syntax
  palette, active-line highlight, caret, autocomplete, tooltips, and search panel follow the Pine
  Editor's light and dark themes.
- The editor stops keyboard event propagation so the chart's symbol search does not receive typed
  characters. The editor host fills the available height and CodeMirror owns its scrolling.
- The status bar shows the editor state on the left, the cursor position ("Line X, Col Y"), and
  "Pine JS" on the right.
- Delete asks for confirmation. The play button reloads the current tab.

## Study template

New scripts start from a minimal working study:

- `metainfo._metainfoVersion: 51`;
- `metainfo.id` generated from the script's internal id, for example
  `<scriptId>@tv-basicstudies-1`;
- a name, description, and short description; the defaults are unique per script
  (`Untitled script <n>`);
- one line plot of the close price;
- a `constructor` with a per-bar `main` that calls `context.new_var`.

The template carries a comment telling the user to keep the metainfo identity stable after adding
the study to a chart. The generated ID is a template default, not Atlas ownership. The injector does
not enforce the format. The user can change the ID, name, or description; doing so after the study is
on a chart can break the chart's saved layout for that study.

## Labels

Atlas renders text labels that studies emit through the chart's `study_graphics` channel. The
renderer is study-agnostic: it does not inspect the study ID, and it does not require the study to
come from an Atlas script. Any main-pane study that emits the `label` carrier is drawn.

### Carrier contract

A study must declare the transparent `label` background style in both metainfo blocks:

```js
metainfo: {
  graphics: {
    backgrounds: { label: { name: "Label" } },
  },
  defaults: {
    graphics: {
      backgrounds: {
        label: { color: "rgba(0,0,0,0)", transparency: 100, visible: true },
      },
    },
  },
}
```

Both blocks are required. The chart resolves the style from `defaults.graphics`; a missing entry
leaves the pane unpainted.

At the last bar, the study emits one batch:

```js
{
  nonseries: true,
  type: "study_graphics",
  data: {
    graphicsCmds: {
      erase: [{ action: "all" }],
      create: {
        backgrounds: [{ styleId: "label", data: labels }],
      },
    },
  },
}
```

A study with plot values returns a composite payload:

```js
{ type: "composite", data: [[barColor], graphicsPayload] }
```

`erase` runs before `create`, so every run replaces the previous batch. Drawings are recomputed on
every run and are never persisted.

### Label fields

| Field       | Default        | Meaning                                                                        |
| ----------- | -------------- | ------------------------------------------------------------------------------ |
| `timeMs`    | required       | Anchor time in epoch milliseconds.                                             |
| `level`     | required       | Anchor price.                                                                  |
| `text`      | `""`           | Text to draw; empty text skips the label. Multi-line allowed.                  |
| `style`     | `"label_down"` | `label_down`, `label_up`, `label_left`, `label_right`, `label_center`, `none`. |
| `size`      | `"auto"`       | `tiny`, `small`, `normal`, `large`, `huge`, `auto`.                            |
| `color`     | none           | Background pill color; omitted means no pill.                                  |
| `textColor` | `"#000000"`    | Text color.                                                                    |
| `align`     | `"center"`     | `left`, `center`, `right`.                                                     |
| `id`        | —              | Unique within the batch; used by the chart for replacement.                    |
| `start`     | —              | Carrier time field; set it to `timeMs`.                                        |
| `stop`      | —              | Carrier time field; set it to `timeMs`.                                        |

`label_upper_left`, `label_lower_left`, `label_upper_right`, and `label_lower_right` are also
supported as combinations of the vertical and horizontal styles.

`timeMs` and `level` are the only required positioning fields. The carrier's `start` and `stop` are
rewritten by the chart and are not timestamps; the renderer always positions with `timeMs`.

### Rendering

- The source registers once per chart as the foreground custom source `label`.
- It draws only on the main-series pane. Labels emitted by studies in separate panes are ignored for
  now.
- Positions are resolved with `timeScale().timeToCoordinate(timeMs / 1000)` and the main pane's
  `priceScale().priceToCoordinate(level)`.
- The renderer draws in media pixels with the rendering-info pixel ratio.
- Labels outside the viewport are culled. At most 1000 labels are drawn per frame.
- Multi-line labels are centered on the anchor; line height follows the text size.
- The renderer reads each study's graphics container on every frame. An empty or missing container
  means no data yet; it does not clear anything.
- A hidden study's labels are skipped.

The renderer attaches from the first ready chart through `onChartWidget`; it does not poll or patch
the chart's pane views.

## Lifecycle and edge cases

- Save reloads only the tab where Save was clicked. Other broker tabs pick up the change on their
  next load.
- A saved script is available in the host Indicators dialog after the reload; the user still chooses
  whether to add it.
- A study already on the chart restores on every load while its script is enabled.
- A deleted or disabled script leaves a failed study in the chart's saved layout. Atlas does not
  clean it up.
- A full browser restart may load a different host layout. The script remains stored and the
  indicator remains in the dialog; whether the study is on the chart depends on the host's saved
  layout.
- A failed store read does not prevent the chart from starting with the host's indicators.

## Theme

The page uses the sampled host widget-bar theme, with fallback tokens for standard TradingView light
and dark themes. The editor's syntax palette, active line, selection, caret, autocomplete, tooltips,
and search panel all use those tokens. The page does not use Svelte component `<style>` blocks; the
shared stylesheet is injected into the chart iframe.

## Decisions and rationale

- **Register through the chart's getter before construction.** The chart restores studies from a
  saved layout while it constructs; a study that is not available from the getter cannot be
  restored. Live registration is not part of the supported widget API. The cost is a reload after
  Save; saving does not add the study to the chart.
- **Study IDs are user-authored.** The label renderer is study-agnostic, so Atlas does not need to
  own study IDs. The user owns the metainfo identity; Atlas does not generate, rewrite, or enforce
  it. A duplicate is skipped and logged. Changing the ID, name, or description after chart use can
  drop the study from the layout.
- **Script names are immutable.** The chart's saved layout identifies the study from its metainfo;
  the Atlas display name is the user's stable handle. Renaming would create a second name for an
  indicator that may already be on a chart. A different name requires a new script.
- **No editor validation.** There is no stable validation API that can judge a study without
  compiling it in the chart. A separate checker would duplicate the contract and still miss runtime
  behavior. Broken scripts save, are skipped, and log to the console; the chart is the source of
  truth.
- **Interim asynchronous store.** The shared Storage API now exists, but indicator persistence has
  not migrated yet. The async interface matches that adapter; the `localStorage` adapter is
  replaceable without touching the editor or injector.
- **Fresh template per New.** Each New generates a new UUID, study ID, unique default name, and
  template, so two new scripts cannot share a default identity or stale editor text.
- **Failed studies are left alone.** Removing a study from a live chart is a host-internal operation
  and is out of scope. The chart shows the failed study; the user removes it there.
- **No automatic add.** The host Indicators dialog is the host surface for adding indicators. Save
  only registers the script.
- **Labels are study-agnostic.** The renderer reads the `label` carrier from any main-pane study. It
  does not keep an Atlas study-ID registry or ask the compiler which studies it registered. This
  lets host or broker studies use the same contract and keeps the renderer independent of the
  indicator store. The cost is that any study using the `label` style is rendered; the style is an
  opt-in contract. Separate panes are a later change.

## Non-goals

- automatic add to a chart
- labels on separate study panes (the renderer is main-pane only in v1)
- editor validation, compile results, error badges, or toasts
- renaming a saved script
- removing failed studies from a chart
- live updates across already-open charts
- a public `window` API
- migration of indicator persistence to the shared Storage API
- multiple chart instances

## Build notes

- The production build escapes non-ASCII code points to `\uXXXX`. Chrome's content-script loader
  rejected some CodeMirror characters, including U+FFFF, as "not UTF-8 encoded."
- CodeMirror 6 is a runtime dependency.
- The editor page is part of the MAIN-world bundle; the content script remains empty.

## Verification

Unit tests:

- store save/delete/read round trip through the async API;
- compiler builds a study from valid source and skips invalid source;
- duplicate study IDs are skipped;
- disabled scripts are not registered;
- the host getter is chained and its studies are preserved;
- the host getter throwing does not prevent Atlas studies from being returned;
- the label source attaches and detaches its custom source;
- a non-Atlas mock study with the `label` carrier renders;
- studies in other panes and malformed label entries are skipped.

Chrome checks on `tv.dhan.co`:

1. Create a script from the template and save.
2. The tab reloads and the indicator appears in the host Indicators dialog.
3. Add it to the chart; the plot renders.
4. Edit the plot logic or styling, save, and reload; the chart restores the updated study.
5. Refresh; the study restores without opening the dialog.
6. Disable and save; the study disappears from the dialog and shows as a failed study.
7. Delete and save; the same failed-study behavior, and the script is gone from the page.
8. Add a study that emits the `label` carrier; its labels render with the requested text, style,
   size, color, and alignment.
9. Zoom and pan; the labels stay anchored to their bars and are culled outside the viewport.
10. Hide, disable, or remove the study; its labels stop drawing. Confirm the host's own studies and
    indicators still work.
11. Type in the editor; the chart's symbol search does not open. Scroll the editor; the editor
    scrolls, not the chart.
12. Check the console for Atlas errors and confirm the host's own indicators still work.

Run `pnpm check`, `pnpm test`, and `pnpm build` before the PR.
