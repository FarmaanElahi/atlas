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

function quote(last: number, time?: number): QuoteData {
  return {
    s: "ok",
    n: "T",
    v: { lp: last, ch: last - 100, chp: last - 100, ltt: time },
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

    emit(quote(100, 1_000));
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

  it("ignores a quote whose ltt is older than the cached quote", () => {
    const { api, emit } = createApi();
    const store = new QuoteStore(api);

    store.acquire("T");
    emit(quote(110, 2_000));
    emit(quote(105, 1_000));

    expect(store.get("T")?.v?.lp).toBe(110);
  });

  it("ignores a quote with the same ltt", () => {
    const { api, emit } = createApi();
    const store = new QuoteStore(api);

    store.acquire("T");
    emit(quote(110, 2_000));
    emit(quote(105, 2_000));

    expect(store.get("T")?.v?.lp).toBe(110);
  });

  it("ignores a quote without ltt", () => {
    const { api, emit } = createApi();
    const store = new QuoteStore(api);

    store.acquire("T");
    emit(quote(110, 2_000));
    emit(quote(105));

    expect(store.get("T")?.v?.lp).toBe(110);
  });

  it("ignores quotes without ltt before any live quote", () => {
    const { api, emit } = createApi();
    const store = new QuoteStore(api);

    store.acquire("T");
    emit(quote(105));
    emit(quote(110));

    expect(store.get("T")).toBeNull();
  });

  it("accepts a newer ltt and keeps updating", () => {
    const { api, emit } = createApi();
    const store = new QuoteStore(api);

    store.acquire("T");
    emit(quote(110, 2_000));
    emit(quote(112, 3_000));

    expect(store.get("T")?.v?.lp).toBe(112);
  });

  it("ignores an error quote and keeps the last live quote", () => {
    const { api, emit } = createApi();
    const store = new QuoteStore(api);

    store.acquire("T");
    emit(quote(110, 2_000));
    emit({ s: "error", n: "T", errmsg: "no data" });

    expect(store.get("T")?.v?.lp).toBe(110);
  });
});
