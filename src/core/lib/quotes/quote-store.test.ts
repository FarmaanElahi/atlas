import { describe, expect, it, vi } from "vitest";
import type { QuoteData } from "@atlas/types/chart";
import { QuoteStore } from "./quote-store";
import type { QuotesApi } from "./quotes";

function createApi() {
  let listener: ((quote: QuoteData) => void) | undefined;
  const stop = vi.fn();
  const subscribe = vi.fn((ticker: string, next: (quote: QuoteData) => void) => {
    void ticker;
    listener = next;
    return stop;
  });

  return {
    api: { subscribe } as unknown as QuotesApi,
    subscribe,
    stop,
    emit: (quote: QuoteData) => listener?.(quote),
  };
}

describe("QuoteStore", () => {
  it("shares one ticker subscription and retains the last quote", () => {
    const { api, subscribe, stop, emit } = createApi();
    const store = new QuoteStore(api);

    const releaseFirst = store.acquire("T");
    const releaseSecond = store.acquire("T");
    expect(subscribe).toHaveBeenCalledTimes(1);
    expect(subscribe).toHaveBeenCalledWith("T", expect.any(Function));

    emit({ s: "ok", n: "T", v: { lp: 100 } });
    expect(store.get("T")).toMatchObject({ s: "ok", n: "T" });

    releaseFirst();
    expect(stop).not.toHaveBeenCalled();
    releaseSecond();
    expect(stop).toHaveBeenCalledTimes(1);

    expect(store.get("T")).toMatchObject({ s: "ok", n: "T" });
    const releaseAgain = store.acquire("T");
    expect(subscribe).toHaveBeenCalledTimes(2);
    expect(store.get("T")).toMatchObject({ s: "ok", n: "T" });
    releaseAgain();
    releaseAgain();
    expect(stop).toHaveBeenCalledTimes(2);
  });
});
