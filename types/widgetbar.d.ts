export type AtlasTheme = "light" | "dark";

export interface MountContext {
  parent: HTMLElement;
  document: Document;
  window: Window;
  getTheme: () => AtlasTheme;
}

export interface WidgetDefinition {
  id: string;
  name: string;
  icon: string;
  mount: (context: MountContext) => void;
}

export interface WidgetBarApi {
  registerWidget: (definition: WidgetDefinition) => void;
  openWidget: (id: string) => void;
  toggleWidget: (id: string) => void;
  closeWidget: () => void;
  getActiveWidget: () => string | null;
}
