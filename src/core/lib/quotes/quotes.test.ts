import { describe, expect, it, vi } from "vitest";
import type { ChartWidget, Datafeed, QuoteData } from "@atlas/types/chart";
import { QuotesApi } from "./quotes";

function widget(datafeed: Pick<Datafeed, "subscribeQuotes" | "unsubscribeQuotes">) {
  return {
    _options: {
      datafeed: {
        resolveSymbol: vi.fn(),
        ...datafeed,
      },
    },
  } as unknown as ChartWidget;
}

function quote(ticker: string, last: number): QuoteData {
  return { s: "ok", n: ticker, v: { lp: last } };
}

describe("QuotesApi", () => {
  it("subscribes per ticker and filters the host quote array", () => {
    let callback: ((quotes: QuoteData[]) => void) | undefined;
    const subscribeQuotes = vi.fn(
      (_symbols: string[], _fastSymbols: string[], listener: (quotes: QuoteData[]) => void) => {
        callback = listener;
      },
    );
    const unsubscribeQuotes = vi.fn();
    const quotes = new QuotesApi(widget({ subscribeQuotes, unsubscribeQuotes }));
    const listener = vi.fn();

    quotes.subscribe("TICKER", listener);
    callback?.([quote("OTHER", 1), quote("TICKER", 2)]);

    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(quote("TICKER", 2));
  });

  it("unsubscribes with the same listener GUID and is idempotent", () => {
    const unsubscribeQuotes = vi.fn();
    const subscribeQuotes = vi.fn();
    const quotes = new QuotesApi(widget({ subscribeQuotes, unsubscribeQuotes }));
    const unsubscribe = quotes.subscribe("TICKER", vi.fn());

    const guid = subscribeQuotes.mock.calls[0]?.[3];
    unsubscribe();
    unsubscribe();

    expect(guid).toBeDefined();
    expect(unsubscribeQuotes).toHaveBeenCalledTimes(1);
    expect(unsubscribeQuotes).toHaveBeenCalledWith(guid);
  });

  it("ignores a late host callback after unsubscribe", () => {
    let callback: ((quotes: QuoteData[]) => void) | undefined;
    const quotes = new QuotesApi(
      widget({
        subscribeQuotes: vi.fn(
          (_symbols: string[], _fastSymbols: string[], listener: (quotes: QuoteData[]) => void) => {
            callback = listener;
          },
        ),
        unsubscribeQuotes: vi.fn(),
      }),
    );
    const listener = vi.fn();

    const unsubscribe = quotes.subscribe("TICKER", listener);
    unsubscribe();
    callback?.([quote("TICKER", 2)]);

    expect(listener).not.toHaveBeenCalled();
  });

  it("uses a separate listener GUID for each subscription", () => {
    const subscribeQuotes = vi.fn();
    const quotes = new QuotesApi(widget({ subscribeQuotes, unsubscribeQuotes: vi.fn() }));

    quotes.subscribe("A", vi.fn());
    quotes.subscribe("B", vi.fn());

    expect(subscribeQuotes.mock.calls[0]?.[3]).not.toBe(subscribeQuotes.mock.calls[1]?.[3]);
  });
});
