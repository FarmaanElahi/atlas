import { afterEach, describe, expect, it, vi } from "vitest";
import { EarningsApi } from "./earnings";
import { EARNINGS_CHANGED, EARNINGS_REQUEST, EARNINGS_RESPONSE } from "./protocol";
import type { EarningsCalendar } from "./types";

const cleanups: Array<() => void> = [];

const calendar: EarningsCalendar = {
  fetchedAt: 123,
  events: [
    {
      exchange: "NSE",
      tradingSymbol: "RELIANCE",
      company: "Reliance Industries",
      dateKey: "2026-11-03",
      status: "scheduled",
      announcedAt: null,
      note: "",
    },
    {
      exchange: "NSE",
      tradingSymbol: "TCS",
      company: "Tata Consultancy Services",
      dateKey: "2026-11-04",
      status: "announced",
      announcedAt: "2026-11-04T13:00:00.000Z",
      note: "Financial Results",
    },
  ],
};

function bridge(
  reply: (request: {
    id: string;
    force?: unknown;
  }) => { ok: true; value: EarningsCalendar } | { ok: false; error: string },
) {
  const listener = (event: MessageEvent) => {
    const data: unknown = event.data;
    if (typeof data !== "object" || data === null) return;
    const request = data as { type?: string; id?: string; force?: unknown };
    if (request.type !== EARNINGS_REQUEST || typeof request.id !== "string") return;

    const response = reply({ id: request.id, force: request.force });
    window.postMessage(
      { type: EARNINGS_RESPONSE, id: request.id, ...response },
      window.location.origin,
    );
  };

  window.addEventListener("message", listener);
  cleanups.push(() => window.removeEventListener("message", listener));
}

afterEach(() => {
  while (cleanups.length) cleanups.pop()?.();
  vi.restoreAllMocks();
});

describe("EarningsApi", () => {
  it("loads the calendar and answers symbol lookups", async () => {
    bridge(() => ({ ok: true, value: calendar }));
    const api = new EarningsApi();

    await expect(api.ready).resolves.toBe("ready");
    expect(api.getState()).toMatchObject({
      status: "ready",
      market: "NSE",
      fetchedAt: 123,
      stale: false,
      loading: false,
      error: null,
    });
    expect(api.getEvents()).toHaveLength(2);
    expect(api.getEventsForDay("2026-11-03")).toHaveLength(1);
    expect(api.getBySymbol({ exchange: "nse", tradingSymbol: "reliance" })).toEqual([
      calendar.events[0],
    ]);
    expect(
      api.getNextEvent({ exchange: "NSE", tradingSymbol: "RELIANCE" }, "2026-11-01"),
    ).toMatchObject({ tradingSymbol: "RELIANCE" });

    api.dispose();
  });

  it("emits the current snapshot immediately to a subscriber", async () => {
    bridge(() => ({ ok: true, value: calendar }));
    const api = new EarningsApi();
    await api.ready;

    const listener = vi.fn();
    const unsubscribe = api.subscribe(listener);

    await vi.waitFor(() => {
      expect(listener).toHaveBeenCalledWith(expect.objectContaining({ status: "ready" }));
    });

    unsubscribe();
    api.dispose();
  });

  it("updates from a cache push without another request", async () => {
    bridge(() => ({ ok: true, value: calendar }));
    const api = new EarningsApi();
    await api.ready;

    const updated: EarningsCalendar = {
      fetchedAt: 456,
      events: calendar.events.slice(0, 1),
      stale: false,
    };
    window.postMessage({ type: EARNINGS_CHANGED, calendar: updated }, window.location.origin);

    await vi.waitFor(() => {
      expect(api.getState().fetchedAt).toBe(456);
      expect(api.getEvents()).toHaveLength(1);
    });

    api.dispose();
  });

  it("becomes unavailable when the first load fails", async () => {
    bridge(() => ({ ok: false, error: "NSE unavailable" }));
    const api = new EarningsApi();

    await expect(api.ready).resolves.toBe("unavailable");
    expect(api.getState()).toMatchObject({
      status: "unavailable",
      events: [],
      loading: false,
      error: "NSE unavailable",
    });

    api.dispose();
  });

  it("keeps the last good events when a later refresh fails", async () => {
    let fail = false;
    bridge(() => (fail ? { ok: false, error: "network down" } : { ok: true, value: calendar }));
    const api = new EarningsApi();
    await api.ready;

    fail = true;
    await api.refresh({ force: true });

    expect(api.getState()).toMatchObject({
      status: "ready",
      stale: true,
      error: "network down",
    });
    expect(api.getEvents()).toHaveLength(2);

    api.dispose();
  });
});
