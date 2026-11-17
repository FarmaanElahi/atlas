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

function quote(values: { lp?: number; ch?: number; chp?: number; ltt?: number }): QuoteData {
  return {
    s: "ok",
    n: "T",
    v: {
      lp: values.lp,
      ch: values.ch,
      chp: values.chp,
      prev_close_price: 100,
      ltt: values.ltt,
    },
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

    emit({ s: "ok", n: "T", v: { lp: 100, ltt: 1_000 } });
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

  it("stores every host field unchanged", () => {
    const { api, emit } = createApi();
    const store = new QuoteStore(api);

    store.acquire("T");
    emit(quote({ lp: 110, ch: 7.25, chp: 6.59, ltt: 1_000 }));

    expect(store.get("T")?.v).toMatchObject({ lp: 110, ch: 7.25, chp: 6.59 });
  });

  it("drops a quote older than the cached last-trade time", () => {
    const { api, emit } = createApi();
    const store = new QuoteStore(api);

    store.acquire("T");
    emit(quote({ lp: 110, ch: 10, chp: 10, ltt: 2_000 }));

    // A reconnect can replay the previous tick after a newer one.
    emit(quote({ lp: 105, ch: 5, chp: 5, ltt: 1_000 }));

    expect(store.get("T")?.v).toMatchObject({ lp: 110, ch: 10, chp: 10 });
  });

  it("accepts a newer quote with the same last-trade time", () => {
    const { api, emit } = createApi();
    const store = new QuoteStore(api);

    store.acquire("T");
    emit(quote({ lp: 105, ch: 5, chp: 5, ltt: 1_000 }));
    emit(quote({ lp: 110, ch: 10, chp: 10, ltt: 1_000 }));

    expect(store.get("T")?.v).toMatchObject({ lp: 110, ch: 10, chp: 10 });
  });

  it("stores an error quote without touching its fields", () => {
    const { api, emit } = createApi();
    const store = new QuoteStore(api);

    store.acquire("T");
    emit({ s: "error", n: "T", errmsg: "no data" });

    expect(store.get("T")).toEqual({ s: "error", n: "T", errmsg: "no data" });
  });
});
