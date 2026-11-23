import { mount } from "svelte";
import { applyTheme, ensureStyles } from "@atlas/core/components/ui/styles";
import type { AtlasTheme } from "@atlas/core/components/widget-bar/widgetbar";
import CommandPalette from "./CommandPalette.svelte";

interface Options {
  theme: AtlasTheme;
  widgets: { id: string; name: string }[];
  openWidget: (id: string) => void;
  closeWidget: () => void;
}

let instance: ReturnType<typeof mount> | undefined;

// Mounted once in the chart document so its dialogs share the chart's theme
// and the same realm as the pages it switches to.
export function mountCommandPalette(document: Document, options: Options): void {
  if (instance || document.getElementById("atlas-command-root")) return;

  ensureStyles(document);
  document.documentElement.dataset.atlasTheme = options.theme;
  applyTheme(document.documentElement);

  const root = document.createElement("div");
  root.id = "atlas-command-root";
  document.body.append(root);

  instance = mount(CommandPalette, {
    target: root,
    props: {
      widgets: options.widgets,
      openWidget: options.openWidget,
      closeWidget: options.closeWidget,
    },
  });
}
