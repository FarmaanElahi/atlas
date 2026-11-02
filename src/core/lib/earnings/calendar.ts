/**
 * Atlas Earnings
 *
 * Host-neutral earnings-calendar data. The service worker fetches and
 * normalizes NSE filings; the page renders the result. Nothing here touches
 * the DOM or `chrome.*`, so the same date and normalization rules are used on
 * both sides of the message bridge.
 *
 * NSE publishes the date of a board meeting, not a time. An announcement time
 * only exists once the company has filed its results, and that is the time
 * shown in the page. Pending rows stay "Scheduled" — Atlas does not invent an
 * expected time.
 */

import { EARNINGS_CACHE_VERSION } from "./protocol";
import type {
  EarningsCacheRecord,
  EarningsCalendar,
  EarningsDayGroup,
  EarningsEvent,
} from "./types";

const MONTHS: Readonly<Record<string, number>> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 86_400_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** Current calendar day in Asia/Kolkata as "YYYY-MM-DD". */
export function istTodayKey(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Add whole days to a "YYYY-MM-DD" string. IST has no DST, so UTC math is safe. */
export function addDateKeyDays(dateKey: string, days: number): string {
  const timestamp = Date.parse(`${dateKey}T00:00:00Z`);
  if (!Number.isFinite(timestamp)) return dateKey;
  return new Date(timestamp + days * DAY_MS).toISOString().slice(0, 10);
}

/** Split "YYYY-MM-DD" into validated parts, or null. */
export function dateKeyParts(dateKey: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return null;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

/** Parse NSE's "30-Oct-2026" (also accepts "2026-10-30") into a date key. */
export function parseNseDateKey(raw: string): string | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim();
  if (!value) return null;

  const word = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/.exec(value);
  if (word) {
    const day = Number(word[1]);
    const monthKey = word[2]?.toLowerCase() ?? "";
    const month = MONTHS[monthKey];
    const year = Number(word[3]);
    if (month === undefined || !Number.isFinite(day) || !Number.isFinite(year)) return null;
    return `${String(year).padStart(4, "0")}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }

  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;

  return null;
}

/**
 * Parse an NSE filing timestamp into epoch ms and its IST calendar day.
 * NSE timestamps are wall-clock IST with no zone suffix.
 */
export function parseNseDateTime(
  raw: string,
): { timestamp: number; iso: string; dateKey: string } | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim();
  if (!value) return null;

  const isoLike = /^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2}):(\d{2})$/.exec(value);
  if (isoLike) {
    return createIstTimestamp(
      Number(isoLike[1]),
      Number(isoLike[2]),
      Number(isoLike[3]),
      Number(isoLike[4]),
      Number(isoLike[5]),
      Number(isoLike[6]),
    );
  }

  const wordLike = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})\s+(\d{2}):(\d{2}):(\d{2})$/.exec(value);
  if (wordLike) {
    const monthKey = wordLike[2]?.toLowerCase() ?? "";
    const month = MONTHS[monthKey];
    if (month === undefined) return null;
    return createIstTimestamp(
      Number(wordLike[3]),
      month + 1,
      Number(wordLike[1]),
      Number(wordLike[4]),
      Number(wordLike[5]),
      Number(wordLike[6]),
    );
  }

  return null;
}

function createIstTimestamp(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
): { timestamp: number; iso: string; dateKey: string } | null {
  if (
    !Number.isFinite(year) ||
    !Number.isFinite(month) ||
    !Number.isFinite(day) ||
    !Number.isFinite(hour) ||
    !Number.isFinite(minute) ||
    !Number.isFinite(second)
  ) {
    return null;
  }

  const timestamp = Date.UTC(year, month - 1, day, hour, minute, second) - IST_OFFSET_MS;
  if (!Number.isFinite(timestamp)) return null;

  const dateKey = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return { timestamp, iso: new Date(timestamp).toISOString(), dateKey };
}

/** "Fri, 30 Oct" in UTC so the already-IST date key never shifts a day. */
export function formatEarningsDate(dateKey: string): string {
  const parts = dateKeyParts(dateKey);
  if (!parts) return dateKey;
  const timestamp = Date.UTC(parts.year, parts.month - 1, parts.day);
  const formatted = new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    weekday: "short",
    day: "2-digit",
    month: "short",
  }).format(new Date(timestamp));
  return formatted.replace(/^(\S+)\s/, "$1, ");
}

/** "18:32" in IST, used for an announced filing time. */
export function formatIstTime(timestamp: number): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(timestamp));
}

/** Relative day label for a section header: Yesterday / Today / Tomorrow, or null. */
export function earningsRelativeDay(
  dateKey: string,
  todayKey = istTodayKey(),
): "Yesterday" | "Today" | "Tomorrow" | null {
  if (dateKey === todayKey) return "Today";
  if (dateKey === addDateKeyDays(todayKey, -1)) return "Yesterday";
  if (dateKey === addDateKeyDays(todayKey, 1)) return "Tomorrow";
  return null;
}

/** Group date-sorted events by IST day, preserving order. */
export function groupEarningsByDay(events: readonly EarningsEvent[]): EarningsDayGroup[] {
  const groups: EarningsDayGroup[] = [];
  for (const event of events) {
    const last = groups[groups.length - 1];
    if (last && last.dateKey === event.dateKey) {
      last.events.push(event);
      continue;
    }
    groups.push({ dateKey: event.dateKey, events: [event] });
  }
  return groups;
}

export interface NseCalendarRow {
  symbol?: unknown;
  company?: unknown;
  purpose?: unknown;
  bm_desc?: unknown;
  date?: unknown;
}

export interface NseAnnouncementRow {
  symbol?: unknown;
  sm_name?: unknown;
  desc?: unknown;
  attchmntText?: unknown;
  an_dt?: unknown;
  sort_date?: unknown;
}

/** NSE categories that restate results but are never the results filing itself. */
const SECONDARY_ANNOUNCEMENT_HINTS: readonly string[] = [
  "newspaper publication",
  "investor presentation",
  "press release",
  "analysts/institutional investor meet",
  "con. call update",
  "reasons for delayed/non-submission",
  "reply to clarification",
];

/** Wording that identifies a results filing when NSE's category is generic. */
const RESULTS_TEXT_HINTS: readonly string[] = [
  "financial result",
  "financials result",
  "results for the period",
  "quarterly result",
  "audited result",
  "un-audited result",
  "half yearly result",
  "financial statement",
  "regulation 33",
];

const CANCELLATION_PATTERN = /\b(cancelled|canceled|postponed|rescheduled)\b/;

function lowercase(value: unknown): string {
  return typeof value === "string" ? value.toLowerCase() : "";
}

function hasResultsText(value: unknown): boolean {
  const text = lowercase(value);
  return RESULTS_TEXT_HINTS.some((hint) => text.includes(hint));
}

/** Newspaper notices, presentations and call updates repeat results; they are not the filing. */
export function isSecondaryAnnouncement(row: NseAnnouncementRow): boolean {
  const desc = lowercase(row.desc);
  return SECONDARY_ANNOUNCEMENT_HINTS.some((hint) => desc.includes(hint));
}

/** True when NSE filed this as the outcome of a board meeting. */
export function isOutcomeAnnouncement(row: NseAnnouncementRow): boolean {
  return lowercase(row.desc).includes("outcome of board meeting");
}

/** Wording or category that identifies results, ignoring bare board-meeting outcomes. */
function hasResultsWording(row: NseAnnouncementRow): boolean {
  if (isSecondaryAnnouncement(row)) return false;

  const desc = lowercase(row.desc);
  const text = lowercase(row.attchmntText);

  if (desc.includes("financial results")) return true;
  if (desc.includes("integrated filing") && desc.includes("financial")) return true;
  if ((isOutcomeAnnouncement(row) || desc.includes("financial")) && hasResultsText(text)) {
    return true;
  }
  return text.includes("financial results for the period");
}

/**
 * Exchange announcements include dividends and notices; keep results filings only.
 *
 * An `Outcome of Board Meeting` is always a candidate. NSE often files it with
 * generic text, so `normalizeEarningsRows` uses the board-meeting calendar to
 * decide whether a bare outcome actually announced results. Secondary notices
 * never qualify.
 */
export function isResultsAnnouncement(row: NseAnnouncementRow): boolean {
  if (isSecondaryAnnouncement(row)) return false;
  return isOutcomeAnnouncement(row) || hasResultsWording(row);
}

interface BoardMeetingInfo {
  ticker: string;
  company: string;
  dateKey: string;
  timestamp: number;
  note: string;
}

interface AnnouncementInfo {
  timestamp: number;
  iso: string;
  dateKey: string;
  note: string;
  company: string;
  /** Board-meeting outcomes outrank other categories; ties keep the first filing. */
  rank: number;
}

function calendarKey(ticker: string, dateKey: string): string {
  return `${ticker}\u0000${dateKey}`;
}

/**
 * Read NSE's board-meeting rows twice: first collect cancellation markers, then
 * keep active financial-results meetings. NSE keeps the original scheduled row
 * next to a "Board meeting Rescheduled" row for the same ticker and date, so the
 * marker has to win regardless of row order. A plain cancellation notice in
 * `bm_desc` also removes the row.
 */
function parseBoardMeetings(calendarRows: readonly unknown[]): BoardMeetingInfo[] {
  const cancelled = new Set<string>();

  for (const raw of calendarRows) {
    if (!raw || typeof raw !== "object") continue;
    const row = raw as NseCalendarRow;
    if (typeof row.symbol !== "string" || !row.symbol.trim()) continue;
    if (typeof row.date !== "string") continue;

    const dateKey = parseNseDateKey(row.date);
    if (!dateKey) continue;

    const purpose = lowercase(row.purpose);
    const description = lowercase(row.bm_desc);
    if (
      !purpose.includes("reschedul") &&
      !purpose.includes("cancel") &&
      !CANCELLATION_PATTERN.test(description)
    ) {
      continue;
    }

    cancelled.add(calendarKey(row.symbol.trim().toUpperCase(), dateKey));
  }

  const meetings: BoardMeetingInfo[] = [];
  const seen = new Set<string>();

  for (const raw of calendarRows) {
    if (!raw || typeof raw !== "object") continue;
    const row = raw as NseCalendarRow;
    if (typeof row.symbol !== "string" || !row.symbol.trim()) continue;
    if (!lowercase(row.purpose).includes("financial results")) continue;
    if (typeof row.date !== "string") continue;

    const dateKey = parseNseDateKey(row.date);
    if (!dateKey) continue;

    const ticker = row.symbol.trim().toUpperCase();
    const key = calendarKey(ticker, dateKey);
    if (cancelled.has(key) || seen.has(key)) continue;
    seen.add(key);

    const timestamp = Date.parse(`${dateKey}T00:00:00Z`);
    if (!Number.isFinite(timestamp)) continue;

    meetings.push({
      ticker,
      company: typeof row.company === "string" && row.company.trim() ? row.company.trim() : ticker,
      dateKey,
      timestamp,
      note: typeof row.bm_desc === "string" ? row.bm_desc.trim() : "",
    });
  }

  return meetings;
}

/**
 * A board-meeting outcome is the primary filing; other results mentions are
 * fallbacks. Within either class the earliest filing wins, so a later
 * collection or update can never replace the first information.
 */
function announcementRank(row: NseAnnouncementRow): number {
  return isOutcomeAnnouncement(row) ? 0 : 1;
}

/**
 * Correlate NSE's filed board-meeting calendar with its corporate-announcement
 * feed.
 *
 * A calendar row becomes "announced" when a results filing for the same ticker
 * lands within three days of the meeting date. The tolerance covers after-hours
 * filings and the occasional early outcome, while keeping a filing for one
 * quarter from marking a board meeting months later. A bare
 * `Outcome of Board Meeting` is accepted only when the same company has an
 * active financial-results meeting that day or the next, since NSE uses that
 * category for dividends, appointments and other board business too.
 *
 * Filings with no calendar row are kept as surprise results on their
 * announcement day — those are exactly the rows a trader cannot afford to miss.
 */
export function normalizeEarningsRows(
  calendarRows: readonly unknown[],
  announcementRows: readonly unknown[],
  minDateKey: string,
): EarningsEvent[] {
  const meetings = parseBoardMeetings(calendarRows);

  // Accepted announcement days for a bare outcome. The next day covers outcomes
  // filed after midnight; the calendar date itself covers the normal case.
  const resultDays = new Map<string, Set<string>>();
  for (const meeting of meetings) {
    const days = resultDays.get(meeting.ticker) ?? new Set<string>();
    days.add(meeting.dateKey);
    days.add(addDateKeyDays(meeting.dateKey, 1));
    resultDays.set(meeting.ticker, days);
  }

  const announcements = new Map<string, AnnouncementInfo>();

  for (const raw of announcementRows) {
    if (!raw || typeof raw !== "object") continue;
    const row = raw as NseAnnouncementRow;
    if (typeof row.symbol !== "string" || !row.symbol.trim()) continue;
    if (!isResultsAnnouncement(row)) continue;

    const rawTime =
      typeof row.sort_date === "string" && row.sort_date.trim()
        ? row.sort_date.trim()
        : typeof row.an_dt === "string" && row.an_dt.trim()
          ? row.an_dt.trim()
          : "";
    if (!rawTime) continue;

    const parsed = parseNseDateTime(rawTime);
    if (!parsed) continue;

    const ticker = row.symbol.trim().toUpperCase();
    const outcome = isOutcomeAnnouncement(row);
    const resultsWording = hasResultsWording(row);
    const correlatedOutcome = outcome && resultDays.get(ticker)?.has(parsed.dateKey) === true;
    if (!resultsWording && !correlatedOutcome) continue;

    const note =
      typeof row.attchmntText === "string" && row.attchmntText.trim()
        ? row.attchmntText.trim()
        : typeof row.desc === "string" && row.desc.trim()
          ? row.desc.trim()
          : "";
    const company = typeof row.sm_name === "string" ? row.sm_name.trim() : "";
    const rank = announcementRank(row);

    const existing = announcements.get(ticker);
    if (
      !existing ||
      rank < existing.rank ||
      (rank === existing.rank && parsed.timestamp < existing.timestamp)
    ) {
      announcements.set(ticker, {
        timestamp: parsed.timestamp,
        iso: parsed.iso,
        dateKey: parsed.dateKey,
        note,
        company,
        rank,
      });
    }
  }

  const events: EarningsEvent[] = [];
  const usedAnnouncements = new Set<string>();
  const seen = new Set<string>();

  for (const meeting of meetings) {
    if (meeting.dateKey < minDateKey) continue;

    const dedupeKey = calendarKey(meeting.ticker, meeting.dateKey);
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const filing = announcements.get(meeting.ticker);
    const nearFiling =
      filing && Math.abs(filing.timestamp - meeting.timestamp) <= 3 * DAY_MS ? filing : null;

    if (nearFiling) usedAnnouncements.add(meeting.ticker);

    events.push({
      exchange: "NSE",
      tradingSymbol: meeting.ticker,
      company: nearFiling?.company || meeting.company,
      dateKey: meeting.dateKey,
      status: nearFiling ? "announced" : "scheduled",
      announcedAt: nearFiling?.iso ?? null,
      note: nearFiling?.note || meeting.note,
    });
  }

  // Surprise filings: results published without a matching board-meeting row.
  for (const [ticker, filing] of announcements) {
    if (usedAnnouncements.has(ticker)) continue;
    if (filing.dateKey < minDateKey) continue;

    const dedupeKey = calendarKey(ticker, filing.dateKey);
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    events.push({
      exchange: "NSE",
      tradingSymbol: ticker,
      company: filing.company || ticker,
      dateKey: filing.dateKey,
      status: "announced",
      announcedAt: filing.iso,
      note: filing.note,
    });
  }

  events.sort((a, b) => {
    if (a.dateKey !== b.dateKey) return a.dateKey < b.dateKey ? -1 : 1;
    if (a.status !== b.status) return a.status === "announced" ? -1 : 1;
    if (a.status === "announced" && b.status === "announced") {
      const aTime = a.announcedAt ?? "";
      const bTime = b.announcedAt ?? "";
      if (aTime !== bTime) return aTime < bTime ? 1 : -1;
    }
    return a.tradingSymbol.localeCompare(b.tradingSymbol);
  });

  return events;
}

/** Keep only rows from the requested IST day onward. */
export function upcomingEarnings(
  events: readonly EarningsEvent[],
  minDateKey: string,
): EarningsEvent[] {
  return events.filter((event) => event.dateKey >= minDateKey);
}

/** Validate a page-message calendar payload before it enters API state. */
export function parseEarningsCalendar(value: unknown): EarningsCalendar | null {
  if (!isRecord(value)) return null;
  if (!Array.isArray(value.events) || typeof value.fetchedAt !== "number") return null;

  const events: EarningsEvent[] = [];
  for (const item of value.events) {
    if (!isRecord(item)) return null;
    const announcedAt = item.announcedAt === undefined ? null : item.announcedAt;
    if (
      typeof item.exchange !== "string" ||
      typeof item.tradingSymbol !== "string" ||
      typeof item.company !== "string" ||
      typeof item.dateKey !== "string" ||
      (item.status !== "scheduled" && item.status !== "announced") ||
      (announcedAt !== null && typeof announcedAt !== "string")
    ) {
      return null;
    }

    events.push({
      exchange: item.exchange,
      tradingSymbol: item.tradingSymbol,
      company: item.company,
      dateKey: item.dateKey,
      status: item.status,
      announcedAt,
      note: typeof item.note === "string" ? item.note : "",
    });
  }

  return {
    events,
    fetchedAt: value.fetchedAt,
    stale: value.stale === true,
  };
}

/** Validate and normalize the service-worker cache record. */
export function parseEarningsCache(value: unknown): EarningsCacheRecord | null {
  if (!isRecord(value)) return null;
  if (value.version !== EARNINGS_CACHE_VERSION || typeof value.fetchedDay !== "string") {
    return null;
  }

  const calendar = parseEarningsCalendar(value);
  if (!calendar) return null;

  return {
    version: EARNINGS_CACHE_VERSION,
    fetchedAt: calendar.fetchedAt,
    fetchedDay: value.fetchedDay,
    events: calendar.events,
  };
}
