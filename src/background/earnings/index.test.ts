import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addDateKeyDays, istTodayKey } from "@atlas/core/lib/earnings/calendar";
import { EARNINGS_CACHE_KEY } from "@atlas/core/lib/earnings/protocol";
import type { EarningsCacheRecord, EarningsEvent } from "@atlas/core/lib/earnings/types";
import { EarningsService } from "./index";

const values = new Map<string, unknown>();
const local = {
  get: vi.fn(async (key: string) => ({ [key]: values.get(key) })),
  set: vi.fn(async (items: Record<string, unknown>) => {
    for (const [key, value] of Object.entries(items)) values.set(key, value);
  }),
};

const fetchMock = vi.fn();

function event(todayKey: string): EarningsEvent {
  return {
    exchange: "NSE",
    tradingSymbol: "RELIANCE",
    company: "Reliance Industries",
    dateKey: todayKey,
    status: "scheduled",
    announcedAt: null,
    note: "",
  };
}

function cache(todayKey: string, fetchedAt: number): EarningsCacheRecord {
  return {
    version: 1,
    fetchedAt,
    fetchedDay: todayKey,
    events: [event(todayKey)],
  };
}

function jsonResponse(rows: unknown[]): Response {
  return { ok: true, json: async () => rows } as Response;
}

beforeEach(() => {
  values.clear();
  local.get.mockClear();
  local.set.mockClear();
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url: string) => {
    if (url.includes("event-calendar")) {
      return jsonResponse([
        {
          symbol: "RELIANCE",
          company: "Reliance Industries",
          purpose: "Financial Results",
          bm_desc: "Board meeting",
          date: istTodayKey(),
        },
      ]);
    }
    if (url.includes("corporate-announcements")) return jsonResponse([]);
    return jsonResponse([]);
  });

  vi.stubGlobal("chrome", { storage: { local } });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("EarningsService", () => {
  it("returns a fresh cache without a network request", async () => {
    const today = istTodayKey();
    const service = new EarningsService();
    values.set(EARNINGS_CACHE_KEY, cache(today, Date.now()));

    const calendar = await service.read();

    expect(calendar).toMatchObject({
      fetchedAt: expect.any(Number),
      stale: false,
      events: [{ tradingSymbol: "RELIANCE" }],
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns a stale cache immediately and refreshes in the background", async () => {
    const today = istTodayKey();
    const service = new EarningsService();
    values.set(EARNINGS_CACHE_KEY, cache(today, Date.now() - 31 * 60_000));

    const calendar = await service.read();

    expect(calendar.stale).toBe(true);
    await vi.waitFor(() => {
      expect(local.set).toHaveBeenCalled();
      const record = values.get(EARNINGS_CACHE_KEY) as EarningsCacheRecord;
      expect(record.fetchedAt).toBeGreaterThan(Date.now() - 60_000);
    });
  });

  it("forces a network refresh even when the cache is fresh", async () => {
    const today = istTodayKey();
    const service = new EarningsService();
    values.set(EARNINGS_CACHE_KEY, cache(today, Date.now()));

    const calendar = await service.read({ force: true });

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("event-calendar"),
      expect.anything(),
    );
    expect(calendar.stale).toBe(false);
    expect(local.set).toHaveBeenCalled();
  });

  it("fetches a cold cache and returns normalized events", async () => {
    const service = new EarningsService();

    const calendar = await service.read();

    expect(calendar.events).toEqual([
      expect.objectContaining({
        exchange: "NSE",
        tradingSymbol: "RELIANCE",
        status: "scheduled",
      }),
    ]);
    expect(local.set).toHaveBeenCalled();
  });

  it("requests the canonical nseindia.in host", async () => {
    const service = new EarningsService();

    await service.read({ force: true });

    const urls = fetchMock.mock.calls.map(([url]) => String(url));
    expect(urls).toContainEqual(
      expect.stringContaining("https://www.nseindia.in/api/event-calendar"),
    );
    expect(urls).toContainEqual(
      expect.stringContaining("https://www.nseindia.in/api/corporate-announcements"),
    );
    expect(urls.every((url) => !url.includes("nseindia.com"))).toBe(true);
  });

  it("throws on a cold-start failure with no cache", async () => {
    fetchMock.mockRejectedValue(new Error("NSE down"));
    const service = new EarningsService();

    await expect(service.read()).rejects.toThrow("NSE event calendar returned no usable data");
  });

  it("returns the stale cache when a forced refresh fails", async () => {
    const today = istTodayKey();
    const service = new EarningsService();
    values.set(EARNINGS_CACHE_KEY, cache(today, Date.now() - 31 * 60_000));
    fetchMock.mockRejectedValue(new Error("NSE down"));

    const calendar = await service.read({ force: true });

    expect(calendar.stale).toBe(true);
    expect(calendar.events).toHaveLength(1);
  });

  it("refreshes a cache from a previous IST day", async () => {
    const today = istTodayKey();
    const yesterday = addDateKeyDays(today, -1);
    const service = new EarningsService();
    values.set(EARNINGS_CACHE_KEY, cache(yesterday, Date.now()));

    const calendar = await service.read();

    expect(calendar.stale).toBe(true);
    await vi.waitFor(() => {
      expect(local.set).toHaveBeenCalled();
      const record = values.get(EARNINGS_CACHE_KEY) as EarningsCacheRecord;
      expect(record.fetchedDay).toBe(today);
    });
  });
});
