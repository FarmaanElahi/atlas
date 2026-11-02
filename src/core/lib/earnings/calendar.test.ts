import { describe, expect, it } from "vitest";
import {
  addDateKeyDays,
  formatEarningsDate,
  formatIstTime,
  istTodayKey,
  normalizeEarningsRows,
  parseEarningsCache,
  parseEarningsCalendar,
  parseNseDateKey,
  parseNseDateTime,
  upcomingEarnings,
} from "./calendar";

const meeting = {
  symbol: "RELIANCE",
  company: "Reliance Industries Limited",
  purpose: "Financial Results",
  bm_desc: "To consider and approve the financial results for the period ended September 30, 2026.",
  date: "03-Nov-2026",
};

function announcement(overrides: Record<string, unknown> = {}) {
  return {
    symbol: "RELIANCE",
    sm_name: "Reliance Industries Limited",
    desc: "Outcome of Board Meeting",
    attchmntText: "Financial Results",
    an_dt: "03-Nov-2026 18:32:00",
    ...overrides,
  };
}

describe("earnings calendar dates", () => {
  it("uses the IST day for today", () => {
    expect(istTodayKey(new Date("2026-11-02T18:29:59Z"))).toBe("2026-11-02");
    expect(istTodayKey(new Date("2026-11-02T18:30:00Z"))).toBe("2026-11-03");
  });

  it("adds days without a timezone shift", () => {
    expect(addDateKeyDays("2026-11-03", -1)).toBe("2026-11-02");
    expect(addDateKeyDays("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("parses NSE date and filing formats", () => {
    expect(parseNseDateKey("3-Nov-2026")).toBe("2026-11-03");
    expect(parseNseDateKey("2026-11-03")).toBe("2026-11-03");
    expect(parseNseDateTime("03-Nov-2026 18:32:00")).toEqual({
      timestamp: Date.parse("2026-11-03T13:02:00.000Z"),
      iso: "2026-11-03T13:02:00.000Z",
      dateKey: "2026-11-03",
    });
  });

  it("formats dates and filing times for the page", () => {
    expect(formatEarningsDate("2026-11-03")).toBe("Tue, 03 Nov");
    expect(formatIstTime(Date.parse("2026-11-03T13:02:00.000Z"))).toBe("18:32");
  });
});

describe("normalizeEarningsRows", () => {
  it("keeps a filed board meeting as scheduled until results arrive", () => {
    const events = normalizeEarningsRows([meeting], [], "2026-11-02");

    expect(events).toEqual([
      {
        exchange: "NSE",
        tradingSymbol: "RELIANCE",
        company: "Reliance Industries Limited",
        dateKey: "2026-11-03",
        status: "scheduled",
        announcedAt: null,
        note: meeting.bm_desc,
      },
    ]);
  });

  it("marks a meeting announced when a results filing is nearby", () => {
    const events = normalizeEarningsRows([meeting], [announcement()], "2026-11-02");

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      exchange: "NSE",
      tradingSymbol: "RELIANCE",
      status: "announced",
      announcedAt: "2026-11-03T13:02:00.000Z",
      note: "Financial Results",
    });
  });

  it("drops cancelled and rescheduled meetings", () => {
    const events = normalizeEarningsRows(
      [
        meeting,
        {
          ...meeting,
          purpose: "Board Meeting Rescheduled",
          bm_desc: "The board meeting has been rescheduled.",
        },
      ],
      [],
      "2026-11-02",
    );

    expect(events).toEqual([]);
  });

  it("ignores secondary announcements that restate results", () => {
    const events = normalizeEarningsRows(
      [meeting],
      [announcement({ desc: "Investor Presentation", attchmntText: "Financial Results" })],
      "2026-11-02",
    );

    expect(events[0]?.status).toBe("scheduled");
    expect(events[0]?.announcedAt).toBeNull();
  });

  it("keeps a results filing without a calendar row as a surprise", () => {
    const events = normalizeEarningsRows(
      [],
      [announcement({ symbol: "TCS", sm_name: "Tata Consultancy Services" })],
      "2026-11-02",
    );

    expect(events).toEqual([
      {
        exchange: "NSE",
        tradingSymbol: "TCS",
        company: "Tata Consultancy Services",
        dateKey: "2026-11-03",
        status: "announced",
        announcedAt: "2026-11-03T13:02:00.000Z",
        note: "Financial Results",
      },
    ]);
  });

  it("does not correlate a filing with a meeting more than three days away", () => {
    const events = normalizeEarningsRows(
      [meeting],
      [announcement({ an_dt: "10-Nov-2026 18:32:00" })],
      "2026-11-02",
    );

    expect(events.map((event) => [event.dateKey, event.status])).toEqual([
      ["2026-11-03", "scheduled"],
      ["2026-11-10", "announced"],
    ]);
  });

  it("does not treat an unrelated bare board-meeting outcome as earnings", () => {
    const events = normalizeEarningsRows(
      [meeting],
      [
        announcement({
          symbol: "TCS",
          sm_name: "Tata Consultancy Services",
          attchmntText: "",
        }),
      ],
      "2026-11-02",
    );

    expect(events).toEqual([
      {
        exchange: "NSE",
        tradingSymbol: "RELIANCE",
        company: "Reliance Industries Limited",
        dateKey: "2026-11-03",
        status: "scheduled",
        announcedAt: null,
        note: meeting.bm_desc,
      },
    ]);
  });

  it("sorts by date, announced first, then latest filing, then symbol", () => {
    const events = normalizeEarningsRows(
      [
        meeting,
        { ...meeting, symbol: "ABB", company: "ABB India", date: "03-Nov-2026" },
        { ...meeting, symbol: "TCS", company: "Tata Consultancy Services", date: "04-Nov-2026" },
      ],
      [
        announcement({ an_dt: "03-Nov-2026 09:00:00" }),
        announcement({
          symbol: "ABB",
          sm_name: "ABB India",
          an_dt: "03-Nov-2026 18:00:00",
        }),
      ],
      "2026-11-02",
    );

    expect(events.map((event) => [event.dateKey, event.status, event.tradingSymbol])).toEqual([
      ["2026-11-03", "announced", "ABB"],
      ["2026-11-03", "announced", "RELIANCE"],
      ["2026-11-04", "scheduled", "TCS"],
    ]);
  });
});

describe("earnings payload validation", () => {
  it("validates a complete calendar", () => {
    const calendar = parseEarningsCalendar({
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
      ],
      fetchedAt: 123,
      stale: true,
    });

    expect(calendar).toMatchObject({
      fetchedAt: 123,
      stale: true,
      events: [{ tradingSymbol: "RELIANCE" }],
    });
  });

  it("rejects a malformed event", () => {
    expect(
      parseEarningsCalendar({
        events: [{ exchange: "NSE", tradingSymbol: "RELIANCE", status: "scheduled" }],
        fetchedAt: 123,
      }),
    ).toBeNull();
  });

  it("validates a cache record and keeps only upcoming rows", () => {
    const cache = parseEarningsCache({
      version: 1,
      fetchedAt: 123,
      fetchedDay: "2026-11-03",
      events: [
        {
          exchange: "NSE",
          tradingSymbol: "OLD",
          company: "Old",
          dateKey: "2026-10-01",
          status: "scheduled",
          announcedAt: null,
          note: "",
        },
        {
          exchange: "NSE",
          tradingSymbol: "NEW",
          company: "New",
          dateKey: "2026-11-03",
          status: "scheduled",
          announcedAt: null,
          note: "",
        },
      ],
    });

    expect(cache?.events).toHaveLength(2);
    expect(upcomingEarnings(cache?.events ?? [], "2026-11-02")).toHaveLength(1);
  });
});
