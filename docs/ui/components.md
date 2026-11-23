# Components: use ui-sdk, style with Atlas

Status: **draft.** This replaces the earlier plan to wrap every component.

## The rule

**Do not build an Atlas wrapper for a component ui-sdk already ships.**

Import the ui-sdk parts directly in the page, then style them in `ui.css` with a
`[data-slot]` selector. A wrapper is only justified when it adds behavior, not a
look.

```svelte
<!-- Correct: the part is used directly. -->
<Menu bind:open onAction={run}>
  <MenuTrigger aria-label="Actions">…</MenuTrigger>
  <MenuContent>
    <MenuItem value="rename">Rename</MenuItem>
    <MenuItem value="delete" destructive>Delete</MenuItem>
  </MenuContent>
</Menu>
```

```svelte
<!-- Wrong: a styling wrapper around a prebuilt component. -->
<Dropdown groups={items} />
```

## Parts to use directly

| Need                   | Import                                                           | Parts                                                                                                                                                                         | Style hook                          |
| ---------------------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| Dropdown, context menu | `@ui-sdk/svelte/menu`                                            | `Menu`, `MenuTrigger`, `MenuContextTrigger`, `MenuContent`, `MenuItem`, `MenuCheckboxItem`, `MenuRadioGroup`, `MenuRadioItem`, `MenuSeparator`, `MenuGroup`, `MenuGroupLabel` | `[data-slot="menu-*"]`              |
| Dialog                 | `@ui-sdk/svelte/dialog`                                          | `Dialog`, `DialogTrigger`, `DialogBackdrop`, `DialogContent`, `DialogTitle`, `DialogDescription`, `DialogClose`                                                               | `[data-slot="dialog-*"]`            |
| Confirmation           | `@ui-sdk/svelte/alert-dialog`                                    | `AlertDialog`, `AlertDialogContent`, `AlertDialogTitle`, `AlertDialogClose`                                                                                                   | `[data-slot="alert-dialog-*"]`      |
| Form field             | `@ui-sdk/svelte/field`                                           | `Field`, `FieldLabel`, `FieldDescription`, `FieldError`                                                                                                                       | `[data-slot="field-*"]`             |
| Text entry             | `@ui-sdk/svelte/input`, `textarea`, `number-input`, `date-input` | the input parts                                                                                                                                                               | `[data-slot="input"]`, …            |
| Closed list            | `@ui-sdk/svelte/select`                                          | `Select`, `SelectTrigger`, `SelectValue`, `SelectContent`, `SelectItem`                                                                                                       | `[data-slot="select-*"]`            |
| Searchable list        | `@ui-sdk/svelte/combobox`                                        | `Combobox`, `ComboboxInput`, `ComboboxContent`, `ComboboxItem`                                                                                                                | `[data-slot="combobox-*"]`          |
| Choice                 | `@ui-sdk/svelte/checkbox`, `radio`, `switch`                     | the choice parts and indicators                                                                                                                                               | `[data-slot="checkbox"]`, …         |
| Segmented choice       | `@ui-sdk/svelte/segmented-control`                               | `SegmentedControl`, `SegmentedControlItem`, `SegmentedControlIndicator`                                                                                                       | `[data-slot="segmented-control-*"]` |
| Tabs                   | `@ui-sdk/svelte/tabs`                                            | `Tabs`, `TabsList`, `TabsTab`, `TabsPanel`                                                                                                                                    | `[data-slot="tabs-*"]`              |
| Disclosure             | `@ui-sdk/svelte/collapsible`                                     | `Collapsible`, `CollapsibleTrigger`, `CollapsiblePanel`                                                                                                                       | `[data-slot="collapsible-*"]`       |
| Anchored panel         | `@ui-sdk/svelte/popover`                                         | `Popover`, `PopoverTrigger`, `PopoverContent`                                                                                                                                 | `[data-slot="popover-*"]`           |
| Hint                   | `@ui-sdk/svelte/tooltip`                                         | `Tooltip`, `TooltipTrigger`, `TooltipContent`                                                                                                                                 | `[data-slot="tooltip-*"]`           |
| Notification           | `@ui-sdk/svelte/toast`                                           | `ToastRegion`, `Toast`, `ToastTitle`, `ToastClose`                                                                                                                            | `[data-slot="toast-*"]`             |
| File picker            | `@ui-sdk/svelte/file-input`                                      | the file input parts                                                                                                                                                          | `[data-slot="file-input"]`          |
| Avatar                 | `@ui-sdk/svelte/avatar`                                          | `Avatar`, `AvatarImage`, `AvatarFallback`                                                                                                                                     | `[data-slot="avatar-*"]`            |
| Scrolling              | `@ui-sdk/svelte/scroll-area`                                     | `ScrollArea`, `ScrollAreaViewport`                                                                                                                                            | `[data-slot="scroll-area-*"]`       |
| Action row             | `@ui-sdk/svelte/toolbar`                                         | the toolbar parts                                                                                                                                                             | `[data-slot="toolbar-*"]`           |

Everything above exists. Do not rebuild it.

## Components Atlas owns

Only where ui-sdk has no equivalent, and only when there is behavior to own.

| Component      | Why it exists                                                                                  |
| -------------- | ---------------------------------------------------------------------------------------------- |
| `DataTable`    | Sort, resize, selection, sticky header, keyboard row navigation. ui-sdk has no table.          |
| `CodeEditor`   | CodeMirror host. ui-sdk has no editor.                                                         |
| `SymbolSearch` | Composition of `Dialog` + `Combobox` parts plus symbol data. No new control.                   |
| Domain atoms   | `ColorRibbon`, `HalalStatusDot`, `EarningsFlag`. These are chart-specific marks, not controls. |

## Presentation is CSS, not a component

Badges, stats, alerts, empty states, and page layout are classes in `ui.css`.
A page writes plain markup with those classes.

| Pattern                    | Class                              |
| -------------------------- | ---------------------------------- |
| Page frame                 | `.atlas-page` (exists)             |
| Panel header, body, footer | `.atlas-panel-*`                   |
| Badge and status           | `.atlas-badge`, `[data-tone]`      |
| Stat value                 | `.atlas-stat`, `.atlas-stat-value` |
| Up/down number             | `.atlas-tone`                      |
| Empty and error body       | `.atlas-empty`                     |
| Inline message             | `.atlas-alert`                     |

Do not create a component to hold a class.

## Styling

1. Style by `[data-slot="..."]`, never by generated id.
2. Use `--ui-*` tokens first. These are ui-sdk's default theme.
3. Add an `--atlas-*` mapping only when the host chart theme is applied.
4. Put every rule in `ui.css`. No `<style>` blocks.

## Adding something

1. Is there a ui-sdk part? Use it directly.
2. Is it only a look? Add a class.
3. Does it need behavior ui-sdk does not have? Build a component, and only then
   write a section here.

There is no step that says "wrap it for consistency". Consistency comes from the
shared CSS and the shared parts, not from a wrapper layer.
