import type { ChartWidget, Datafeed, QuoteData } from "@atlas/types/chart";

/** Per-component quote subscriptions backed by the host datafeed. */
export class QuotesApi {
  private readonly datafeed: Datafeed;
  private sequence = 0;

  constructor(widget: ChartWidget) {
    this.datafeed = widget._options.datafeed;
  }

  subscribe(ticker: string, listener: (quote: QuoteData) => void): () => void {
    const listenerGUID = `atlas-quotes-${++this.sequence}`;
    let active = true;

    this.datafeed.subscribeQuotes(
      [ticker],
      [],
      (quotes) => {
        if (!active) return;

        for (const quote of quotes) {
          if (quote.n === ticker) listener(quote);
        }
      },
      listenerGUID,
    );

    return () => {
      if (!active) return;
      active = false;
      this.datafeed.unsubscribeQuotes(listenerGUID);
    };
  }
}
