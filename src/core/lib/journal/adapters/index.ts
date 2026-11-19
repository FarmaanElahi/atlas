import type { BrokerId, ParseResult } from "../types";
import { parseZerodhaTradebook } from "./zerodha";

/**
 * A broker tradebook reader. The contract is content-based, so a JSON or
 * live-API adapter is a new registry entry and no storage change.
 */
export interface TradebookAdapter {
  id: BrokerId;
  name: string;
  parse(content: string): ParseResult;
}

const adapters = new Map<BrokerId, TradebookAdapter>();

export function registerAdapter(adapter: TradebookAdapter): void {
  adapters.set(adapter.id, adapter);
}

export function getAdapter(id: string): TradebookAdapter | undefined {
  return adapters.get(id as BrokerId);
}

export function listAdapters(): TradebookAdapter[] {
  return [...adapters.values()];
}

registerAdapter({
  id: "zerodha",
  name: "Zerodha Console tradebook",
  parse: parseZerodhaTradebook,
});
