<script lang="ts">
  import { basicSetup } from "codemirror";
  import { javascript } from "@codemirror/lang-javascript";
  import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
  import { EditorState } from "@codemirror/state";
  import { EditorView, keymap } from "@codemirror/view";
  import { tags } from "@lezer/highlight";
  import { onMount, tick } from "svelte";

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
  let menuOpen = $state(false);
  let cursorLine = $state(1);
  let cursorCol = $state(1);

  let editorHost: HTMLDivElement;
  let nameInput = $state<HTMLInputElement>();
  let menuRoot: HTMLDivElement;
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
    menuOpen = false;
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
    menuOpen = false;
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
    nameInput?.focus();
    nameInput?.select();
  }

  async function save(): Promise<void> {
    menuOpen = false;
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
    menuOpen = false;
    const script = activeScript;
    if (!script) return;
    if (!window.confirm(`Delete "${script.name}"?`)) return;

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
    menuOpen = false;
    status = "Reloading chart…";
    window.location.reload();
  }

  function toggleMenu(event: MouseEvent): void {
    event.stopPropagation();
    menuOpen = !menuOpen;
  }

  function toggleEnabled(): void {
    const script = activeScript;
    if (!script) return;
    script.enabled = !script.enabled;
    menuOpen = false;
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
    if (event.key === "Escape") menuOpen = false;
    event.stopPropagation();
  }

  onMount(() => {
    editor = new EditorView({
      parent: editorHost,
      state: EditorState.create({ doc: "", extensions: extensions() }),
    });
    updateCursor(editor.state);

    void load();

    const frameDocument = editorHost.ownerDocument;
    const closeMenuOnPointerDown = (event: PointerEvent) => {
      if (!menuOpen) return;
      const target = event.target as Node | null;
      if (target && menuRoot?.contains(target)) return;
      menuOpen = false;
    };
    frameDocument.addEventListener("pointerdown", closeMenuOnPointerDown);

    return () => {
      frameDocument.removeEventListener("pointerdown", closeMenuOnPointerDown);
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
>
  <div class="atlas-pine-header">
    <span class="atlas-pine-header-title">Pine JS</span>
    <button
      class="atlas-pine-header-button"
      type="button"
      title="New script"
      onclick={() => void newScript()}
    >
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
    </button>
  </div>

  <div class="atlas-pine-title-row" bind:this={menuRoot}>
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

    {#if activeScript && !activeScript.saved}
      <input
        class="atlas-pine-title-input"
        bind:this={nameInput}
        value={activeScript.name}
        placeholder="Name"
        spellcheck="false"
        oninput={(event) => onName(event.currentTarget.value)}
      />
      <button
        class="atlas-pine-chevron-button"
        type="button"
        title="Script menu"
        onclick={toggleMenu}
      >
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
      </button>
    {:else}
      <button class="atlas-pine-title" type="button" title="Script menu" onclick={toggleMenu}>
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
      </button>
    {/if}

    <button
      class="atlas-pine-play"
      type="button"
      title="Reload chart"
      disabled={!activeScript}
      onclick={reload}
    >
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M8 5v14l11-7z" />
      </svg>
    </button>
    <button
      class="atlas-pine-save"
      type="button"
      disabled={!activeScript}
      onclick={() => void save()}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M7 18a4 4 0 0 1 0-8 5 5 0 0 1 9.6-1.5A3.5 3.5 0 0 1 17 18" />
        <path d="M12 12v6M9.5 14.5 12 12l2.5 2.5" />
      </svg>
      Save
    </button>

    {#if menuOpen}
      <div class="atlas-pine-menu" role="menu">
        {#if activeScript}
          <button
            class="atlas-pine-menu-item"
            type="button"
            role="menuitem"
            onclick={() => void save()}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M7 18a4 4 0 0 1 0-8 5 5 0 0 1 9.6-1.5A3.5 3.5 0 0 1 17 18" />
              <path d="M12 12v6M9.5 14.5 12 12l2.5 2.5" />
            </svg>
            <span class="atlas-pine-menu-name">Save script</span>
            <span class="atlas-pine-shortcut">⌘S</span>
          </button>
          <button
            class="atlas-pine-menu-item"
            type="button"
            role="menuitemcheckbox"
            aria-checked={activeScript.enabled}
            onclick={toggleEnabled}
          >
            <span class="atlas-pine-check">
              {#if activeScript.enabled}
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
              {/if}
            </span>
            <span class="atlas-pine-menu-name">Enabled</span>
          </button>
          <button
            class="atlas-pine-menu-item"
            type="button"
            role="menuitem"
            onclick={() => void deleteScript()}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M4 7h16M9 7V5h6v2M7 7l1 13h8l1-13" />
            </svg>
            <span class="atlas-pine-menu-name">Delete script</span>
          </button>
          <div class="atlas-pine-menu-separator"></div>
        {/if}

        <button
          class="atlas-pine-menu-item"
          type="button"
          role="menuitem"
          onclick={() => void newScript()}
        >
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
          <span class="atlas-pine-menu-name">New script</span>
        </button>

        <div class="atlas-pine-menu-separator"></div>
        <div class="atlas-pine-menu-label">Scripts</div>

        {#each scripts as script (script.id)}
          <button
            class="atlas-pine-menu-item"
            class:active={script.id === activeId}
            type="button"
            role="menuitem"
            onclick={() => selectScript(script.id)}
          >
            <span class="atlas-pine-check">
              {#if script.id === activeId}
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
              {/if}
            </span>
            <span class="atlas-pine-menu-name">{script.name}{script.saved ? "" : " *"}</span>
          </button>
        {/each}

        {#if scripts.length === 0}
          <div class="atlas-pine-menu-empty">No scripts</div>
        {/if}
      </div>
    {/if}
  </div>

  <div class="atlas-indicators-editor" bind:this={editorHost}></div>

  <div class="atlas-pine-statusbar">
    <span class="atlas-pine-status">{status}</span>
    <span class="atlas-pine-cursor">Line {cursorLine}, Col {cursorCol}</span>
    <span class="atlas-pine-mode">Pine JS</span>
  </div>
</div>
