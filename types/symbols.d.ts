export interface ResolvedSymbol {
  symbol: string;
  name: string;
  ticker: string;
  description: string;
  logoUrl: string | null;
  resolved: boolean;
}

/** The public API exposed at `window.atlasSymbols`. */
export interface SymbolsApi {
  resolve(symbol: string): Promise<ResolvedSymbol>;
  resolveMany(symbols: string[]): Promise<ResolvedSymbol[]>;
}
