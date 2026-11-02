import type { ChartWidget, Datafeed, SymbolInfo } from "../../../../types/chart";

/** Host datafeed proxy exposed at `window.atlasSymbols`. */
export class Symbols {
  private readonly datafeed: Datafeed;

  constructor(widget: ChartWidget) {
    this.datafeed = widget._options.datafeed;
  }

  async resolve(symbol: string) {
    return new Promise<SymbolInfo | null>((resolve) => {
      try {
        this.datafeed.resolveSymbol(symbol, resolve, () => resolve(null));
      } catch (error) {
        console.warn("[atlas:symbols] resolveSymbol failed", error);
        resolve(null);
      }
    });
  }

  async resolveMany(symbols: string[]) {
    return Promise.all(symbols.map((symbol) => this.resolve(symbol)));
  }
}
