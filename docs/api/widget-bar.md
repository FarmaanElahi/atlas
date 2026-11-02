# Widget bar API

Status: **internal v1**

Code:

- `src/core/components/widget-bar/widgetbar.ts`
- `src/core/components/widget-bar/find-widget-bar.ts`
- `types/widgetbar.d.ts`

Related: [Atlas architecture](../architecture.md).

## Purpose

The widget bar API lets Atlas features add tabs and full-height pages to the
host TradingView widget bar. It is the first Atlas API and is intentionally
internal.

It does not remove, hide, or reorder host widgets. It does not replace the host
widget bar. If the host does not expose a widget bar, the API stays inert.

## Contract

```ts
type AtlasTheme = "light" | "dark";

interface MountContext {
  parent: HTMLElement;
  document: Document;
  window: Window;
  getTheme: () => AtlasTheme;
}

interface WidgetDefinition {
  id: string;
  name: string;
  icon: string;
  mount: (context: MountContext) => void;
}

interface WidgetBarApi {
  registerWidget(definition: WidgetDefinition): void;
  openWidget(id: string): void;
  toggleWidget(id: string): void;
  closeWidget(): void;
  getActiveWidget(): string | null;
}
```

The single API instance is available at `window.atlasWidgetBar`. It is the
`WidgetBar` class instance, not a separate facade.

`WidgetDefinition` fields:

- `id` is the stable key for registration and programmatic control.
- `name` is the tab tooltip and accessible label.
- `icon` is an SVG string using `currentColor`.
- `mount` is called once, lazily, the first time the page opens.

## Usage

```ts
const bar = window.atlasWidgetBar;

bar.registerWidget({
  id: "watchlist",
  name: "Watchlist",
  icon: "<svg ...>...</svg>",
  mount({ parent }) {
    parent.textContent = "Watchlist";
  },
});

bar.openWidget("watchlist");
bar.toggleWidget("watchlist");
bar.closeWidget();
bar.getActiveWidget(); // "watchlist" | null
```

Programmatic control is for other Atlas modules. Broker page code should not
depend on this API.

## Host assumptions

- The page has at most one TradingView widget bar.
- The chart UI is in a same-origin iframe.
- The widget bar exposes a private layout at
  `widgetbar()._widgetbar.layout`.
- The layout exposes `createPage()`, `switchPage()`, `setMinimizedState()`, and
  `requestOptimalWidth()`.
- The host widget bar object exposes `changeWidgetBarVisibility()`.
- An Atlas page is created by the host layout, but its content is owned by Atlas.

If the chart widget, widget bar, or layout is missing, Atlas does not throw or
create a bar.

## Boot and attach

1. `main.js` runs in the MAIN world at `document_start` and calls
   `bootstrapTradingView()`.
2. `bootstrapTradingView()` wraps `TradingView.widget` and publishes the first
   constructed widget that exposes `widgetbar()` at `window.__atlas_tv`.
3. It registers a ready hook that injects `window.atlasWatchlist` and
   `window.atlasSymbols`, creates the `WidgetBar` controller, installs
   `window.atlasWidgetBar`, and installs `findWidgetBar` discovery.
4. The capture layer waits once for `widget.chartReady` (falling back to
   `widget.onChartReady`) and invokes the ready hooks.
5. The Watchlist and Symbols APIs are created with the ready widget.
6. `WidgetBar` resolves `widgetbar()._widgetbar.layout` and installs
   `findWidgetBar` in the chart iframe.
7. It creates a host page and Atlas tab for every definition currently in the
   registry.

The capture and MAIN-world pieces are described in the
[architecture document](../architecture.md).

## Registration

`registerWidget` may be called before or after attach.

- **Before attach:** the definition is stored in the Atlas registry. Nothing is
  rendered yet.
- **After attach:** the tab and page are created immediately.
- **Order:** registration order defines page order.
- **Duplicates:** a second registration with the same `id` throws. Duplicate tabs
  would make `openWidget` ambiguous.
- **Removal:** unregistration is not supported. Pages and tabs persist for the
  session.

The Atlas registry, not the host `widgetConfig`, is the source of truth for
Atlas metadata. The host layout only creates page containers.

Why registration is append-only:

- The private host layout does not provide a safe page/tab removal lifecycle.
- Removing a mounted page would require an unmount contract that v1 does not
  have.
- Stable IDs and order are more useful to features than runtime removal.

## Host layout adapter

Opening a page uses the private layout primitives:

```text
openWidget(id):
  index = layout.pages.indexOf(page)
  layout.switchPage(index)
  layout.setMinimizedState(false)
  widgetbar.changeWidgetBarVisibility(true)
  layout.requestOptimalWidth()
  mountPage()             // first open only

closeWidget():
  layout.setMinimizedState(true)
  layout.requestOptimalWidth()
```

Atlas does not manipulate host width or visibility with its own CSS. The host
owns those concerns.

Why the private layout:

- TradingView has no public extension API for adding a full widget-bar page.
- `layout.createPage()` creates a container without registering a new host
  widget type.
- `createWidget()` and `widgetConfig` are for host widget types; Atlas must not
  modify those registries.

The API is a guarded dependency: if the private shape changes, Atlas should stay
inert rather than corrupt the host UI.

## Open, close, toggle, and active state

- `openWidget(id)` switches to the page, expands the bar, requests the optimal
  width, and mounts the page if needed.
- `toggleWidget(id)` closes the page when it is the active Atlas page; otherwise
  it opens it.
- `closeWidget()` collapses the bar and clears the active Atlas widget.
- `getActiveWidget()` returns the active Atlas ID or `null`.

The host page object's `onActiveStateChange(active)` callback is the source of
truth for Atlas tab state:

- Sets `aria-pressed`.
- Toggles `atlas-active`.
- Toggles the host's generated active class, discovered from the host tab
  template or stylesheet.
- Sets or clears `activeId`.

This means selecting a host tab or collapsing the bar clears Atlas's active
state without a second state machine.

An unknown widget ID or a call made before the layout exists is a no-op.

## Mount lifecycle

- Mount is lazy: it happens on the first open.
- Mount happens once. Collapsing keeps the DOM and component state alive;
  reopening does not mount again.
- After mount, the widget owns its content. The widget bar controls visibility
  only.
- There is no unmount or teardown contract in v1.

The mount context is deliberately in the chart iframe realm:

```ts
{
  parent,    // Atlas root inside the host page
  document,  // chart iframe document
  window,    // chart iframe window
  getTheme,  // current host theme, read on demand
}
```

This prevents a top-level consumer from creating nodes with the wrong document
or passing chart DOM to the wrong realm.

Why lazy, one-time mounting:

- Registration and attach should not render content the user has not opened.
- Host collapse is common; preserving page state is expected.
- A page feature may load data or create a chart-specific view; remounting on
  every open would duplicate that work.

## Tab creation

Atlas clones an existing host tab instead of recreating host button markup.

- Clone a host tab button from the right toolbar.
- Remove the template's `id`.
- Remove generated host active classes.
- Set `data-name="atlas-${id}"`, `aria-label`, `data-tooltip`, `aria-pressed`,
  and `tabindex`.
- Replace the icon with the definition's SVG.
- Copy the host icon SVG's width and height because the host icon slot does not
  size a bare SVG.
- Insert the tab before the host filler element, after the host tabs.
- Fall back to a plain button if no host template exists.

Why clone host tabs:

- Native styling, interaction states, and theme behavior come from the host.
- Recreating the host button is brittle across TradingView versions.
- A clone naturally follows host CSS changes without a second design system.

The tab's visible label is not rendered. `name` appears in the tooltip and ARIA
label only, matching the host icon-button model.

## Frame access

The top-level page owns `window.atlasWidgetBar`. The chart iframe owns the
widget-bar DOM.

`findWidgetBar()` is installed in same-origin frames:

```ts
findWidgetBar(): WidgetBarApi | null
```

It walks up the parent chain until it finds `atlasWidgetBar` or reaches the top.
A top-level discovery observer injects the helper into existing and future
same-origin iframes, including nested frames. Iframe `load` events reinstall it
after navigation.

Why this shape:

- Consumers do not need to know whether they run in the top-level page or the
  chart iframe.
- The controller queries `iframe.contentDocument` on demand instead of storing
  frame references.
- Weak collections hold observation state, not strong iframe references.
- No cross-origin bridge in v1.
- If the chart iframe is removed or replaced, Atlas does not restore or
  re-attach the old widget. Host lifetime wins.

## Theme integration

The mount context exposes `getTheme()` so page features can ask for the current
host theme. The UI subsystem also sets `data-atlas-theme` on each page root and
samples the host widget bar's rendered colors into `--atlas-*` tokens.

The widget bar owns the mount root and active state; the Svelte/CSS system owns
the visual token details. See
[UI and theme](../architecture.md#ui-and-theme) in the architecture document.

## Dependencies and cross-cutting decisions

### Platform and injection

- **Use a Chrome extension.** Atlas must run inside a broker page without asking
  the broker to integrate a library.
- **Inject MAIN-world code at `document_start`.** The TradingView constructor
  must be wrapped before the host constructs its chart.
- **Build direct IIFEs with Vite.** No CRXJS or async loader. A delayed module
  can miss the constructor, and the extension does not need a larger plugin
  runtime.
- **Keep the content and MAIN bundles separate.** They live in different worlds
  and cannot share module state. The isolated-world content script is currently
  empty; all v1 behavior is MAIN-world.
- **Do not use a framework for the host adapter.** Svelte is used only where
  reactive UI helps; capture and widget-bar logic stay small and direct.

### Capture

- **Wrap `TradingView.widget`.** Hosts store the chart instance under different
  global names. Wrapping the broker-neutral constructor avoids host-specific
  globals.
- **Capture the first widget that exposes `widgetbar()`.** The widget bar is a
  page-level singleton in v1. Multiple chart instances are out of scope.
- **Publish the captured instance at `window.__atlas_tv`.** It is the canonical
  pointer for Atlas modules and keeps host access explicit.
- **Stay inert when capture fails.** A missing `widgetbar()` or layout means no
  attachment and no throw.
- **Target standard TradingView.** Dhan is the first test target, not the API's
  identity. Host quirks belong behind a small adapter, not in broker-specific
  core branches.

### Page UI integration

- **Use Svelte 5 for pages.** It compiles small and gives pages a normal
  component/state model. SvelteKit is unnecessary routing and SSR; web components
  would add manual state and a Shadow DOM boundary that the iframe already
  provides.
- **Inject one shared CSS file into the chart iframe.** Svelte component styles
  target the top-level document, not the iframe. A single injected stylesheet
  also keeps design tokens and page styles consistent.
- **Keep design-system UI under `components/ui` and pages under `pages`.** The
  widget bar is a host adapter, not a page feature.
- **Sample rendered host colors.** Dhan's chart exposes one useful `--tv-*`
  variable and uses a custom dark palette. A fixed standard TradingView palette
  would not match the host.
- **Fall back to `data-atlas-theme` tokens.** Standard TradingView dark/light
  values cover hosts that expose no usable variables and the first frame before
  sampling runs.
- **Re-sample with MutationObserver.** Theme changes update tokens without
  polling; the observer watches the host root, body, and widget-bar containers.
- **Keep tokens on each page root.** Pages mount independently; scoping tokens to
  the root avoids leaking styles into host widgets.
- **Use `color-mix()` for derived surfaces.** Panels and hovers follow the sampled
  foreground instead of introducing a second hardcoded palette.
- **No component-level `<style>` blocks.** They would not reach the iframe.
- **Pages are scaffolds for now.** Watchlist, Earnings, Scanner, and Pine JS
  prove registration, mount, and theming; their features are separate work.

## API decisions and rationale

- **Internal, not public.** No versioning, external trust boundary, or plugin
  platform. The API can change with Atlas features.
- **One class instance on `window.atlasWidgetBar`.** It owns registration,
  discovery, mounting, and page control; there is no parallel control facade.
- **Widget-bar singleton.** The API takes a widget ID, not a chart or bar ID.
  Multiple chart instances are out of scope.
- **Atlas-owned registry.** Metadata and registration order live in Atlas, not
  the host `widgetConfig`.
- **Dynamic but append-only registration.** Features can register late; tabs and
  pages cannot be removed safely through the private layout.
- **Duplicate IDs throw.** The ID is the control key; duplicates are a
  programming error.
- **`createPage()` for containers.** It adds custom content without registering
  a new host widget type.
- **Namespaced page names.** `atlas-${id}` keeps Atlas pages identifiable inside
  the host layout.
- **Host layout primitives for visibility.** The host owns sizing and collapse;
  Atlas should not fight it with CSS.
- **Host callback for active state.** Avoids a second active state that can drift
  when the user selects a host tab.
- **Lazy, persistent mount.** Avoids unnecessary work and preserves page state
  across collapse.
- **Clone host tabs.** Preserves native styling and interaction behavior.
- **Remove host IDs and active classes.** A clone must not duplicate DOM IDs or
  inherit stale active state.
- **Insert before the filler.** Keeps the add-only contract and host layout
  intent.
- **Icon as `currentColor` SVG.** Icons follow host theme without a separate
  color API.
- **Copy host icon dimensions.** Bare SVG sizing in the host slot is not
  guaranteed.
- **Tooltip/ARIA label only.** The host tab model is icon-only.
- **Frame helper walks same-origin parents.** Consumers do not need frame-layout
  knowledge.
- **Discovery observer over polling.** The frame may appear before or after
  Atlas attaches; MutationObserver and `load` are event-driven.
- **No iframe references.** Query on demand; avoid stale frame state and
  replacement complexity.
- **No iframe recovery.** The host owns the iframe lifecycle; re-attaching would
  need a new state policy.
- **No teardown.** Pages persist; unregistration is a future decision.

## Non-goals and open questions

Non-goals for v1:

- Public plugin API or API versioning
- Unregistration, teardown, or page removal
- Multiple chart instances
- Removing, hiding, or reordering host widgets
- Popovers, flyouts, or action-only tabs
- Cross-origin frame bridge
- Recovery after chart iframe replacement
- Real Watchlist, Earnings, Scanner, or Pine JS features

Open questions:

- How should a second broker be adapted without leaking selectors into the
  widget-bar core?
- What is the safest policy for future TradingView layout changes?
- Should iframe replacement be recovered once Atlas pages own more state?
- Should any part of this API become public after the internal contract
  stabilizes?
