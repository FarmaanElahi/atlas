# Kit catalog

Status: **not specified yet.** This page is filled at gate G2, one component at a
time, before the component is built.

The roll-up in [inventory.md](../inventory.md#kit-roll-up) is the authoritative
list of what the kit must contain and which inventory IDs each component
replaces. This page adds the part names, props, states, tokens, and keyboard
contract for each one.

A component is only built after its section here is written.

## Required components

From the inventory roll-up.

### Shell

- [ ] `PageShell`
- [ ] `PageHeader`
- [ ] `Section`, `SectionHeader`
- [ ] `Toolbar`
- [ ] `StatusBar`

### Actions

- [ ] `Button`
- [ ] `IconButton`
- [ ] `Toggle`
- [ ] `Kbd`
- [ ] `Chip`

### Forms

- [ ] `Field`
- [ ] `Input`
- [ ] `NumberInput`
- [ ] `DateInput`
- [ ] `Textarea`
- [ ] `Select`
- [ ] `Combobox`
- [ ] `Checkbox`
- [ ] `CheckboxGroup`
- [ ] `SegmentedControl`
- [ ] `FileInput`
- [ ] `FormRow`
- [ ] `FormLayout`

### Overlays

- [ ] `Dialog`
- [ ] `ConfirmDialog`
- [ ] `Menu`
- [ ] `ContextMenu`
- [ ] `Popover`
- [ ] `Tooltip`
- [ ] `Toast`

### Navigation

- [ ] `Tabs`
- [ ] `Disclosure`

### Data display

- [ ] `DataTable`
- [ ] `ColumnResizer`
- [ ] `Stat`
- [ ] `ToneValue`
- [ ] `Badge`
- [ ] `EmptyState`
- [ ] `Alert`
- [ ] `DescriptionText`
- [ ] `ListRow`
- [ ] `WizardStep`

### Domain

- [ ] `SymbolAvatar`
- [ ] `HalalStatusDot`
- [ ] `EarningsFlag`
- [ ] `ColorRibbon`
- [ ] `ColorSwatchGroup`
- [ ] `CodeEditor`
- [ ] `Icon`

### Internal

These are not standalone components. They are used by the targets above.

- [ ] `ScrollArea` inside `DataTable`, `Dialog`, `PageShell`
- [ ] `Spinner` inside `Button` and `IconButton`
- [ ] `Separator` inside `Menu`, `Toolbar`, `PageHeader`
- [ ] `ProtectedText` inside `Stat`, `ToneValue`, `DataTable`

## Template

Every component section uses this shape.

```md
## Button

- Source: `@ui-sdk/svelte/button`, root part mapped to `<button>`.
- Replaces: WL-28, WL-49, ...
- Parts: `[data-slot="button"]`, `[data-slot="button-icon"]`
- Props: `variant`, `size`, `disabled`, `pending`, `type`
- States: `data-variant`, `data-size`, `data-pending`, `aria-disabled`
- Tokens: `--atlas-control-sm`, `--atlas-radius-control`, `--atlas-accent`
- Keyboard: native. Enter and Space activate. Disabled stays focusable when
  `pending` so focus is not lost.
- Differs from ui-sdk: adds `pending` and Atlas density.
```
