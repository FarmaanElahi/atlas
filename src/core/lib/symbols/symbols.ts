import type { ChartWidget, Datafeed, SymbolInfo } from "../../../../types/chart";

/** Host datafeed proxy exposed at `window.atlasSymbols`. */
export class SymbolsApi {
  private readonly datafeed: Datafeed;

  constructor(widget: ChartWidget) {
    this.datafeed = widget._options.datafeed;
  }

  async resolve(symbol: string) {
    return new Promise<SymbolInfo>((resolve, reject) => {
      this.datafeed.resolveSymbol(symbol, resolve, reject);
    });
  }

  async resolveMany(symbols: string[]) {
    return Promise.all(symbols.map((symbol) => this.resolve(symbol)));
  }
}
