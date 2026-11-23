<script lang="ts">
  import { basicSetup } from "codemirror";
  import { javascript } from "@codemirror/lang-javascript";
  import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
  import { EditorState } from "@codemirror/state";
  import { EditorView, keymap } from "@codemirror/view";
  import { tags } from "@lezer/highlight";
  import { onMount, tick } from "svelte";
  import { confirm } from "@ui-sdk/svelte/alert-dialog";
  import { Button } from "@ui-sdk/svelte/button";
  import { Toolbar, ToolbarButton } from "@ui-sdk/svelte/toolbar";
  import { createInputController, Input } from "@ui-sdk/svelte/input";
  import {
    Menu,
    MenuCheckboxItem,
    MenuContent,
    MenuGroupLabel,
    MenuItem,
    MenuItemIndicator,
    MenuRadioGroup,
    MenuRadioItem,
    MenuSeparator,
    MenuTrigger,
  } from "@ui-sdk/svelte/menu";
  import { OverlayHost } from "@ui-sdk/svelte/overlays";

  import { indicatorStore, type IndicatorScript } from "../../lib/indicator/store";

  interface EditorScript extends IndicatorScript {
    saved: boolean;
    savedSource: string;
    savedName: string;
    savedEnabled: boolean;
  }

  const atlasHighlight = HighlightStyle.define([
    { tag: [tags.keyword, tags.modifier, tags.operatorKeyword], color: "var(--atlas-syn-keyword)" },
    { tag: [tags.string, tags.special(tags.string)], color: "var(--atlas-syn-string)" },
    { tag: [tags.number], color: "var(--atlas-syn-number)" },
    { tag: [tags.bool, tags.null], color: "var(--atlas-syn-keyword)" },
    {
      tag: [tags.comment, tags.lineComment, tags.blockComment],
      color: "var(--atlas-syn-comment)",
      fontStyle: "italic",
    },
    {
      tag: [tags.function(tags.variableName), tags.function(tags.propertyName)],
      color: "var(--atlas-syn-function)",
    },
    {
      tag: [tags.variableName, tags.propertyName, tags.definition(tags.variableName)],
      color: "var(--atlas-syn-variable)",
    },
    { tag: [tags.typeName, tags.className], color: "var(--atlas-syn-type)" },
    { tag: [tags.operator, tags.punctuation], color: "var(--atlas-syn-operator)" },
  ]);

  const editorTheme = EditorView.theme({
    "&": { backgroundColor: "transparent", color: "var(--atlas-fg)", height: "100%" },
    ".cm-content": { caretColor: "var(--atlas-fg)", padding: "8px 0" },
    ".cm-line": { padding: "0 12px" },
    ".cm-gutters": {
      backgroundColor: "transparent",
      color: "var(--atlas-muted)",
      border: "none",
      paddingLeft: "8px",
    },
    ".cm-activeLine": { backgroundColor: "var(--atlas-active-line)" },
    ".cm-activeLineGutter": { backgroundColor: "transparent", color: "var(--atlas-fg)" },
    ".cm-cursor, .cm-dropCursor": {
      borderLeftColor: "var(--atlas-fg)",
      borderLeftWidth: "1.5px",
    },
    ".cm-tooltip": {
      border: "1px solid var(--atlas-border)",
      backgroundColor: "var(--atlas-bg)",
      color: "var(--atlas-fg)",
    },
    ".cm-tooltip-autocomplete": {
      backgroundColor: "var(--atlas-bg)",
      color: "var(--atlas-fg)",
    },
    ".cm-tooltip-autocomplete > ul > li": {
      color: "var(--atlas-fg)",
    },
    ".cm-tooltip-autocomplete > ul > li[aria-selected]": {
      backgroundColor: "var(--atlas-hover)",
      color: "var(--atlas-fg)",
    },
    ".cm-completionLabel": { color: "var(--atlas-fg)" },
    ".cm-completionMatchedText": {
      color: "var(--atlas-accent)",
      textDecoration: "none",
      fontWeight: "600",
    },
    ".cm-completionDetail": { color: "var(--atlas-muted)", fontStyle: "normal" },
    ".cm-panel": {
      backgroundColor: "var(--atlas-bg)",
      color: "var(--atlas-fg)",
    },
    ".cm-textfield": {
      backgroundColor: "var(--atlas-panel)",
      color: "var(--atlas-fg)",
      border: "1px solid var(--atlas-border)",
    },
    ".cm-selectionBackground": { backgroundColor: "var(--atlas-selection) !important" },
    ".cm-scroller": {
      fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
      fontSize: "13px",
      lineHeight: "1.55",
    },
  });

  function createTemplate(id: string, name: string): string {
    const label = JSON.stringify(name);
    return `function createStudy(PineJS) {
  // Keep metainfo.id, name, and description stable after adding this study to a chart:
  // the chart layout uses them to restore the study.
  return {
    name: ${label},
    metainfo: {
      _metainfoVersion: 51,
      id: "${id}@tv-basicstudies-1",
      name: ${label},
      description: ${label},
      shortDescription: ${label},
      is_price_study: true,
      linkedToSeries: true,
      isCustomIndicator: true,
      format: { type: "price", precision: 2 },
      plots: [{ id: "plot_0", type: "line", display: 0 }],
      styles: { plot_0: { title: "Close" } },
      defaults: {
        styles: {
          plot_0: { color: "#2962FF", linewidth: 2, transparency: 0, display: 0 },
        },
        inputs: {},
      },
      inputs: [],
    },
    constructor: function () {
      this.main = function (context) {
        const close = context.symbol.close;
        context.new_var(close);
        return [close];
      };
    },
  };
}`;
  }

  let scripts = $state<EditorScript[]>([]);
  let activeId = $state<string | null>(null);
  let status = $state("");
  let cursorLine = $state(1);
  let cursorCol = $state(1);

  const TITLE_ID = "atlas-pine-title";
  let pageRoot: HTMLDivElement;
  let editorHost: HTMLDivElement;
  const nameField = createInputController();
  let editor: EditorView | null = null;
  let syncing = false;

  const activeScript = $derived(scripts.find((script) => script.id === activeId) ?? null);

  function isDirty(script: EditorScript | null): boolean {
    if (!script) return false;
    return (
      !script.saved ||
      script.source !== script.savedSource ||
      script.name !== script.savedName ||
      script.enabled !== script.savedEnabled
    );
  }

  function markDirty(): void {
    status = "Unsaved changes";
  }

  function syncDirty(script: EditorScript | null): void {
    status = isDirty(script) ? "Unsaved changes" : "";
  }

  function updateCursor(state: EditorState): void {
    const head = state.selection.main.head;
    const line = state.doc.lineAt(head);
    cursorLine = line.number;
    cursorCol = head - line.from + 1;
  }

  function extensions() {
    return [
      basicSetup,
      javascript(),
      syntaxHighlighting(atlasHighlight),
      editorTheme,
      keymap.of([
        {
          key: "Mod-s",
          run: () => {
            void save();
            return true;
          },
        },
      ]),
      EditorView.updateListener.of((update) => {
        if (update.selectionSet || update.docChanged) updateCursor(update.state);
        if (!update.docChanged || syncing) return;
        const script = activeScript;
        if (!script) return;
        script.source = update.state.doc.toString();
        markDirty();
      }),
    ];
  }

  function setEditorSource(next: string): void {
    if (!editor) return;
    syncing = true;
    editor.setState(EditorState.create({ doc: next, extensions: extensions() }));
    updateCursor(editor.state);
    syncing = false;
  }

  function selectScript(id: string): void {
    const script = scripts.find((item) => item.id === id) ?? null;
    activeId = script?.id ?? null;
    setEditorSource(script?.source ?? "");
    syncDirty(script);
  }

  async function load(): Promise<void> {
    const stored = await indicatorStore.getAll();
    scripts = stored.map((script) => ({
      ...script,
      saved: true,
      savedSource: script.source,
      savedName: script.name,
      savedEnabled: script.enabled,
    }));

    const first = scripts[0];
    if (first) selectScript(first.id);
    else {
      activeId = null;
      status = "";
      setEditorSource("");
    }
  }

  function nextUntitledName(): string {
    let index = 1;
    let name = `Untitled script ${index}`;
    while (scripts.some((script) => script.name === name)) {
      index += 1;
      name = `Untitled script ${index}`;
    }
    return name;
  }

  async function newScript(): Promise<void> {
    const id = crypto.randomUUID();
    const name = nextUntitledName();
    const script: EditorScript = {
      id,
      name,
      source: createTemplate(id, name),
      enabled: true,
      updatedAt: Date.now(),
      saved: false,
      savedSource: "",
      savedName: "",
      savedEnabled: true,
    };

    scripts = [...scripts, script];
    selectScript(id);
    markDirty();

    await tick();
    nameField.focus();
    const input = pageRoot.ownerDocument.getElementById(TITLE_ID);
    if (input?.tagName === "INPUT") (input as HTMLInputElement).select();
  }

  async function save(): Promise<void> {
    const script = activeScript;
    if (!script) return;

    const name = script.name.trim();
    if (!name) {
      status = "Give the script a name.";
      return;
    }

    if (scripts.some((item) => item.id !== script.id && item.name === name)) {
      status = "That name is already used.";
      return;
    }

    script.name = name;
    script.updatedAt = Date.now();

    try {
      await indicatorStore.save({
        id: script.id,
        name: script.name,
        source: script.source,
        enabled: script.enabled,
        updatedAt: script.updatedAt,
      });
    } catch (error) {
      console.warn("[atlas:indicators] Could not save script:", error);
      status = "Could not save.";
      return;
    }

    script.saved = true;
    script.savedSource = script.source;
    script.savedName = script.name;
    script.savedEnabled = script.enabled;
    status = "Saved — reloading chart…";
    window.location.reload();
  }

  async function deleteScript(): Promise<void> {
    const script = activeScript;
    if (!script) return;
    const agreed = await confirm({
      title: `Delete "${script.name}"?`,
      description: "This removes the script from the chart.",
      confirmLabel: "Delete",
    });
    if (!agreed) return;

    if (script.saved) {
      try {
        await indicatorStore.delete(script.id);
      } catch (error) {
        console.warn("[atlas:indicators] Could not delete script:", error);
        status = "Could not delete.";
        return;
      }
    }

    scripts = scripts.filter((item) => item.id !== script.id);
    const next = scripts[0] ?? null;

    if (next) {
      selectScript(next.id);
    } else {
      activeId = null;
      status = "";
      setEditorSource("");
    }

    if (script.saved) {
      status = "Deleted — reloading chart…";
      window.location.reload();
    } else {
      status = "Draft removed.";
    }
  }

  function reload(): void {
    status = "Reloading chart…";
    window.location.reload();
  }

  function handleMenuAction(value: string): void {
    if (value === "save") void save();
    else if (value === "delete") void deleteScript();
    else if (value === "new") void newScript();
  }

  function setEnabled(checked: boolean): void {
    const script = activeScript;
    if (!script) return;
    script.enabled = checked;
    markDirty();
  }

  function onName(value: string): void {
    const script = activeScript;
    if (!script || script.saved) return;
    script.name = value;
    markDirty();
  }

  // Keep the chart's symbol search and other key handlers from seeing editor keys.
  function stopKeys(event: KeyboardEvent): void {
    event.stopPropagation();
  }

  onMount(() => {
    editor = new EditorView({
      parent: editorHost,
      state: EditorState.create({ doc: "", extensions: extensions() }),
    });
    updateCursor(editor.state);

    void load();

    return () => {
      editor?.destroy();
    };
  });
</script>

<!-- The page root is a keyboard boundary, not a control. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
  class="atlas-page atlas-indicators"
  role="group"
  aria-label="Indicators"
  onkeydown={stopKeys}
  onkeypress={stopKeys}
  onkeyup={stopKeys}
  bind:this={pageRoot}
>
  <div class="atlas-pine-header">
    <span class="atlas-pine-header-title">Pine JS</span>
    <Button aria-label="New script" onclick={() => void newScript()}>
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        aria-hidden="true"
      >
        <path d="M12 5v14M5 12h14" />
      </svg>
    </Button>
  </div>

  <div class="atlas-pine-title-row">
    <span class="atlas-pine-logo" aria-hidden="true">
      <svg
        viewBox="0 0 44 44"
        fill="none"
        stroke="currentColor"
        stroke-width="3"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="M17 13l-8 9 8 9M27 13l8 9-8 9" />
        <path d="M25 11l-6 22" />
      </svg>
    </span>

    <Menu
      onAction={handleMenuAction}
      onCheckedChange={(checked, details) => {
        if (details.value === "enabled") setEnabled(checked);
      }}
    >
      {#if activeScript && !activeScript.saved}
        <Input
          controller={nameField}
          id={TITLE_ID}
          class="atlas-pine-title-input"
          value={activeScript.name}
          placeholder="Name"
          spellcheck="false"
          onValueChange={onName}
        />
        <MenuTrigger aria-label="Script menu">
          <svg
            class="atlas-pine-chevron"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M6 9l6 6 6-6" />
          </svg>
        </MenuTrigger>
      {:else}
        <MenuTrigger aria-label="Script menu">
          <span class="atlas-pine-title-text">{activeScript?.name ?? "No script"}</span>
          <svg
            class="atlas-pine-chevron"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M6 9l6 6 6-6" />
          </svg>
        </MenuTrigger>
      {/if}

      <MenuContent align="start" sideOffset={4}>
        {#if activeScript}
          <MenuItem value="save">Save script</MenuItem>
          <MenuCheckboxItem value="enabled" checked={activeScript.enabled}>
            Enabled
          </MenuCheckboxItem>
          <MenuItem value="delete" destructive>Delete script</MenuItem>
          <MenuSeparator />
        {/if}
        <MenuItem value="new">New script</MenuItem>
        <MenuSeparator />
        <MenuRadioGroup value={activeId ?? ""} onValueChange={(value) => selectScript(value)}>
          <MenuGroupLabel>Scripts</MenuGroupLabel>
          {#if scripts.length === 0}
            <MenuItem value="empty" disabled>No scripts</MenuItem>
          {:else}
            {#each scripts as script (script.id)}
              <MenuRadioItem value={script.id}>
                <MenuItemIndicator keepMounted>
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M5 12l5 5L20 7" />
                  </svg>
                </MenuItemIndicator>
                {script.name}{script.saved ? "" : " *"}
              </MenuRadioItem>
            {/each}
          {/if}
        </MenuRadioGroup>
      </MenuContent>
    </Menu>

    <Toolbar class="atlas-pine-actions" aria-label="Script actions">
      <ToolbarButton aria-label="Reload chart" disabled={!activeScript} onclick={reload}>
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M8 5v14l11-7z" />
        </svg>
      </ToolbarButton>
      <ToolbarButton disabled={!activeScript} onclick={() => void save()}>Save</ToolbarButton>
    </Toolbar>
  </div>

  <div class="atlas-indicators-editor" bind:this={editorHost}></div>

  <div class="atlas-pine-statusbar">
    <span class="atlas-pine-status">{status}</span>
    <span class="atlas-pine-cursor">Line {cursorLine}, Col {cursorCol}</span>
    <span class="atlas-pine-mode">Pine JS</span>
  </div>
</div>

<OverlayHost />
