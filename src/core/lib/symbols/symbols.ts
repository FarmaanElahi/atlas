import type { ChartWidget, Datafeed, SearchSymbolResultItem, SymbolInfo } from "@atlas/types/chart";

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

  async search(query: string, exchange = "", symbolType = ""): Promise<SearchSymbolResultItem[]> {
    return new Promise<SearchSymbolResultItem[]>((resolve, reject) => {
      this.datafeed.searchSymbols(query, exchange, symbolType, resolve, reject);
    });
  }
}
