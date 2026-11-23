import { createMenuController } from "@ui-sdk/svelte/menu";

export interface SymbolMenuPayload {
  symbol: string;
}

export type SymbolMenu = ReturnType<typeof createMenuController<SymbolMenuPayload>>;

export const SYMBOL_MENU = Symbol("atlas-symbol-menu");
