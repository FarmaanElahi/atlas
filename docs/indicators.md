# Indicators

Status: draft. This document is the implementation contract for dynamic indicator injection.

## Goal

Let a user write a Pine JS indicator in the Atlas Indicators page, persist it, and make it available
to the host chart's Indicators dialog. Saving does not add the indicator to a chart. An indicator
already on a chart restores on the next load because the chart's indicator getter returns it.

Terms are defined in [GLOSSARY.md](../GLOSSARY.md). The decisions behind this contract are in
[ADR 0001](adr/0001-register-through-custom-indicators-getter.md),
[ADR 0002](adr/0002-user-authored-study-ids.md),
[ADR 0003](adr/0003-no-editor-validation.md), and
[ADR 0004](adr/0004-script-names-immutable.md).

## Scope

In scope:

- an Indicators page in the Atlas widget bar;
- creating, editing, enabling, disabling, saving, and deleting indicator scripts;
- an async indicator store with a `localStorage` adapter;
- chaining the widget's custom-indicators getter and compiling enabled scripts into studies;
- a CodeMirror editor with a working study template.

Out of scope:

- custom label rendering;
- adding a saved indicator to a chart automatically;
- editor validation, compile results, error badges, or toasts;
- renaming a saved script;
- removing failed studies from a chart;
- live updates across already-open charts;
- a public `window` API;
- the shared persistence backend.

## User flows

### Create and save

1. Open the Indicators page.
2. Click New. A draft appears with a fresh study template and a unique editable name
   (`Untitled script <n>`). Every New call gets a new script id, a new study id in the template, and
   a new default study name.
3. Write the source and choose a unique name.
4. Click Save or press `Mod-s`.
5. The script is persisted and the name locks.
6. The current broker tab reloads.
7. The chart re-runs its indicator getter. The new indicator appears in the Indicators dialog. It is
   not added to the chart.

### Edit

1. Select a saved script.
2. Edit the source.
3. Save. The current tab reloads.
4. If the indicator is on the chart, the chart restores it with the new code. If it is not, the next
   time the user adds it from the dialog it uses the new code.

The chart's saved layout identifies the study through its metainfo. Changing the study's
`metainfo.name`, `metainfo.description`, or `metainfo.id` after the study is on a chart can make the
chart drop it from the layout. That is the user's responsibility; the edit still saves.

### Enable and disable

The enabled flag is saved with the script. Enabled scripts are compiled and registered; disabled
scripts are stored but not returned by the getter. A disabled indicator that is already on a chart
becomes a failed study after the reload.

### Delete

Delete asks for confirmation, removes the script, and reloads the current tab. A deleted indicator
that is already on a chart becomes a failed study. Atlas does not remove it from the layout.

### Refresh

On every chart load the getter returns every enabled script. A study already in the chart's saved
layout restores automatically. A study not in the layout is only listed in the Indicators dialog.

### Unsaved changes

Edits are kept per script in memory. Switching scripts preserves the draft. Collapsing the widget bar
preserves it. A full tab reload discards it. There is no discard prompt. Save and `Mod-s` are the
only writes.

## Data model

```ts
interface IndicatorScript {
  /** Internal, stable script id. Never shown as the chart identity. */
  id: string;
  /** Unique display name in the Indicators page. Immutable after the first save. */
  name: string;
  /** Pine JS source. Contains the study's metainfo and study ID. */
  source: string;
  enabled: boolean;
  updatedAt: number;
}
```

The study ID is not a separate field. It lives inside `source` as `metainfo.id`, is user-authored,
and is not generated or rewritten by Atlas. A duplicate ID in one registration pass is skipped and
logged.

## Store

```ts
interface IndicatorStore {
  getAll(): Promise<IndicatorScript[]>;
  save(script: IndicatorScript): Promise<void>;
  delete(id: string): Promise<void>;
}
```

- The API is asynchronous even though the interim adapter is `localStorage`. The shared
  `chrome.storage.sync` adapter must drop in without changing the editor or injector.
- The interim adapter stores one JSON array under `atlas.indicators.v1`.
- A corrupt or unreadable store returns an empty list and logs. The chart still starts with the
  host's indicators.
- The injector reads the store when the getter runs and builds the studies for that call.
- The editor reads the store on mount and keeps its own state while the page is open.

## Injection

`src/core/lib/indicator/inject.ts` installs a hook with `onBeforeWidgetConstruct` from
`src/core/patch/tradingview.ts`.

For each widget:

1. Read the host's existing `custom_indicators_getter` or `getCustomIndicators`.
2. Replace both with a chained getter.
3. In the chained getter, await the host's getter and collect its studies.
4. Await the store, compile every enabled script, and append the studies Atlas can build.
5. Return the host's studies followed by Atlas's studies.

Compilation uses `new Function` in the chart page. The user's source is the `createStudy` function
definition and nothing else. Atlas evaluates that definition as an expression, then calls the
function with the chart's PineJS runtime:

```js
const createStudy = new Function(`return (\n${source}\n)`)();
const study = createStudy(PineJS);
```

The `return (...)` is the evaluation wrapper, not part of the user's code. The function's own return
is its study object; the injector does not return the function to the chart. A source like the
"Smart Candles" sample fits this contract: it is self-contained, takes `PineJS`, and returns its
study.

A script that throws while building its study is skipped and logged. A study without a
`metainfo.id` or an own `constructor` is also skipped. Atlas does not validate scripts for the user
and does not show the result in the editor.

The getter is installed on every widget the capture sees. The Indicators page remains mounted once in
the first widget bar, per the v2 architecture.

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
  palette, active-line highlight, autocomplete, and tooltips follow the Pine Editor's light and dark
  themes.
- The editor stops keyboard event propagation so the chart's symbol search does not receive typed
  characters. The editor host fills the available height and CodeMirror owns its scrolling. Both are
  verified in Chrome.
- The status bar shows the editor state on the left, the cursor position ("Line X, Col Y"), and
  "Pine JS" on the right. Status text is limited to: "Unsaved changes", "Give the script a name.",
  "That name is already used.", "Saved — reloading chart…", "Deleted — reloading chart…",
  "Draft removed.", "Reloading chart…", and storage failure messages.
- Delete asks for confirmation. The play button reloads the current tab.
- The page does not validate the script source, show compile results, or show a label-rendering
  note.

### Study template

New scripts start from a minimal working study:

- `metainfo._metainfoVersion: 51`;
- `metainfo.id` generated from the script's internal id, for example
  `<scriptId>@tv-basicstudies-1`;
- a name, description, and short description the user can edit; the defaults are unique per script
  (`Untitled script <n>`);
- one line plot of the close price;
- a `constructor` with a per-bar `main` that calls `context.new_var`.

The template carries a comment telling the user to keep the metainfo identity stable after adding the
study to a chart. The generated ID is a template default, not Atlas ownership. The injector does not
enforce the format. The user can change the ID, name, or description, and doing so after the study is
on a chart can break the chart's saved layout for that study.

## Acceptance

Unit tests:

- store save/delete/read round trip through the async API;
- compiler builds a study from valid source and skips invalid source;
- duplicate study IDs are skipped;
- disabled scripts are not registered;
- the host getter is chained and its studies are preserved;
- the host getter throwing does not prevent Atlas studies from being returned.

Chrome checks on `tv.dhan.co`:

1. Open the Indicators page and create a script from the template.
2. Save; the tab reloads and the indicator appears in the host Indicators dialog.
3. Add it to the chart; the plot renders.
4. Edit the plot logic or styling (not the metainfo name, description, or ID), save, and reload; the
   chart restores the updated study.
5. Change the metainfo name or description after the study is on the chart; the chart drops it from
   the saved layout. This is expected and documented.
6. Refresh the page; the study restores without opening the dialog.
7. Disable and save; the study disappears from the dialog and shows as a failed study on the chart.
8. Delete and save; the same failed-study behavior, and the script is gone from the page.
9. Type in the editor; the chart's symbol search does not open. Scroll the editor; the editor
   scrolls, not the chart. The chart still works.
10. Check the console for Atlas errors and confirm the host's own indicators still work.

Run `pnpm check`, `pnpm test`, and `pnpm build` before the PR.
