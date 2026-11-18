import { SvelteMap } from "svelte/reactivity";
import type { QuoteData } from "@atlas/types/chart";
import type { QuotesApi } from "./quotes";

interface QuoteSubscription {
  stop: () => void;
  refs: number;
}

function finite(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * Shared quote cache and reference-counted datafeed subscriptions.
 *
 * Rows read cached quotes and acquire a ticker for as long as they render.
 * A remount never clears the last quote; the datafeed subscription is only
 * released when the last row using that ticker goes away.
 */
export class QuoteStore {
  private readonly quotes = new SvelteMap<string, QuoteData>();
  private readonly subscriptions = new Map<string, QuoteSubscription>();
  private readonly lastTradeTimes = new Map<string, number>();

  constructor(private readonly api: QuotesApi) {}

  get(ticker: string): QuoteData | null {
    return this.quotes.get(ticker) ?? null;
  }

  acquire(ticker: string): () => void {
    let subscription = this.subscriptions.get(ticker);
    if (!subscription) {
      const stop = this.api.subscribe(ticker, (quote) => {
        // A quote without a last-trade time is either the host's getQuotes
        // snapshot or an error. It cannot be ordered against the live stream,
        // so it must not replace the last quote.
        const nextTime = quote.s === "ok" ? finite(quote.v?.ltt) : null;
        if (nextTime === null) return;

        const previousTime = this.lastTradeTimes.get(ticker);
        if (previousTime !== undefined && nextTime <= previousTime) return;

        this.lastTradeTimes.set(ticker, nextTime);
        this.quotes.set(ticker, quote);
      });
      subscription = { stop, refs: 0 };
      this.subscriptions.set(ticker, subscription);
    }

    subscription.refs += 1;
    let active = true;

    return () => {
      if (!active) return;
      active = false;

      const current = this.subscriptions.get(ticker);
      if (!current) return;
      current.refs -= 1;
      if (current.refs > 0) return;

      current.stop();
      this.subscriptions.delete(ticker);
    };
  }
}

let store: QuoteStore | null = null;
let storeApi: QuotesApi | null = null;

export function getQuoteStore(api = window.atlasQuotes): QuoteStore | null {
  if (!api) return null;
  if (!store || storeApi !== api) {
    store = new QuoteStore(api);
    storeApi = api;
  }
  return store;
}
