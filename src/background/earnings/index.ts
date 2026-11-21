import {
  EARNINGS_CACHE_KEY,
  EARNINGS_CACHE_VERSION,
  EARNINGS_WINDOW_DAYS,
} from "@atlas/core/lib/earnings/protocol";
import {
  addDateKeyDays,
  istTodayKey,
  normalizeEarningsRows,
  parseEarningsCache,
  upcomingEarnings,
} from "@atlas/core/lib/earnings/calendar";
import type { EarningsCalendar, EarningsCacheRecord } from "@atlas/core/lib/earnings/types";
import { registerBackgroundHandler } from "../utils/router";

const ALARM_NAME = "atlas:earnings-refresh";
const REFRESH_MINUTES = 30;
const TTL_MS = 30 * 60_000;
const FETCH_TIMEOUT_MS = 20_000;
const WARM_UP_TIMEOUT_MS = 10_000;
const ANNOUNCEMENT_LOOKBACK_DAYS = 3;

// NSE serves these endpoints from nseindia.in and 301s the .com host. Fetching
// the canonical host avoids a redirect to a host the manifest does not cover,
// which would drop the extension's CORS exemption.
const NSE_CALENDAR_URL = "https://www.nseindia.in/api/event-calendar";
const NSE_ANNOUNCEMENTS_URL = "https://www.nseindia.in/api/corporate-announcements";
const NSE_HOME_URL = "https://www.nseindia.in/";

function toNseParamDate(dateKey: string): string {
  const [year, month, day] = dateKey.split("-");
  return `${day}-${month}-${year}`;
}

function forceFromPayload(payload: unknown): boolean {
  return (
    typeof payload === "object" &&
    payload !== null &&
    (payload as { force?: unknown }).force === true
  );
}

function calendarFrom(
  record: EarningsCacheRecord,
  yesterdayKey: string,
  stale: boolean,
): EarningsCalendar {
  return {
    events: upcomingEarnings(record.events, yesterdayKey),
    fetchedAt: record.fetchedAt,
    stale,
  };
}

export class EarningsService {
  private inFlight: Promise<EarningsCalendar> | null = null;

  install(): void {
    registerBackgroundHandler("earnings/request", (payload) =>
      this.read({ force: forceFromPayload(payload) }),
    );

    chrome.alarms.onAlarm.addListener(this.onAlarm);
    void this.ensureAlarm().catch((error: unknown) => {
      console.warn("[atlas:earnings] could not create refresh alarm", error);
    });

    // Warm the cache when the worker starts. A stale cache returns immediately
    // and this call starts the refresh in the background.
    void this.read().catch((error: unknown) => {
      console.warn("[atlas:earnings] initial load failed", error);
    });
  }

  async read(options: { force?: boolean } = {}): Promise<EarningsCalendar> {
    const todayKey = istTodayKey();
    const yesterdayKey = addDateKeyDays(todayKey, -1);
    const cached = await this.readCache();

    if (cached && !options.force) {
      const fresh = cached.fetchedDay === todayKey && Date.now() - cached.fetchedAt < TTL_MS;
      if (fresh) return calendarFrom(cached, yesterdayKey, false);

      void this.refresh(todayKey).catch((error: unknown) => {
        console.warn("[atlas:earnings] background refresh failed", error);
      });
      return calendarFrom(cached, yesterdayKey, true);
    }

    if (cached) {
      try {
        return await this.refresh(todayKey);
      } catch (error) {
        console.warn("[atlas:earnings] forced refresh failed", error);
        return calendarFrom(cached, yesterdayKey, true);
      }
    }

    return this.refresh(todayKey);
  }

  private async readCache(): Promise<EarningsCacheRecord | null> {
    try {
      const stored = await chrome.storage.local.get(EARNINGS_CACHE_KEY);
      return parseEarningsCache(stored[EARNINGS_CACHE_KEY]);
    } catch (error) {
      console.warn("[atlas:earnings] cache read failed", error);
      return null;
    }
  }

  private async writeCache(record: EarningsCacheRecord): Promise<void> {
    try {
      await chrome.storage.local.set({ [EARNINGS_CACHE_KEY]: record });
    } catch (error) {
      console.warn("[atlas:earnings] cache write failed", error);
    }
  }

  private refresh(todayKey: string): Promise<EarningsCalendar> {
    if (this.inFlight) return this.inFlight;

    const request = this.fetchCalendar(todayKey)
      .then(async (calendar) => {
        await this.writeCache({
          version: EARNINGS_CACHE_VERSION,
          fetchedAt: calendar.fetchedAt,
          fetchedDay: todayKey,
          events: calendar.events,
        });
        return calendar;
      })
      .finally(() => {
        this.inFlight = null;
      });

    this.inFlight = request;
    return request;
  }

  private async fetchCalendar(todayKey: string): Promise<EarningsCalendar> {
    const yesterdayKey = addDateKeyDays(todayKey, -1);
    const toDateKey = addDateKeyDays(todayKey, EARNINGS_WINDOW_DAYS);
    const announcementFromKey = addDateKeyDays(todayKey, -ANNOUNCEMENT_LOOKBACK_DAYS);

    const calendarUrl = `${NSE_CALENDAR_URL}?from_date=${toNseParamDate(yesterdayKey)}&to_date=${toNseParamDate(toDateKey)}`;
    const announcementsUrl = `${NSE_ANNOUNCEMENTS_URL}?index=equities&from_date=${toNseParamDate(announcementFromKey)}&to_date=${toNseParamDate(todayKey)}`;

    const [calendarRows, announcementRows] = await Promise.all([
      this.fetchRows(calendarUrl, true),
      this.fetchRows(announcementsUrl, false),
    ]);

    if (!calendarRows) throw new Error("NSE event calendar returned no usable data");

    const events = normalizeEarningsRows(calendarRows, announcementRows ?? [], yesterdayKey);

    return { events, fetchedAt: Date.now(), stale: false };
  }

  private async fetchRows(url: string, retry: boolean): Promise<unknown[] | null> {
    const first = await this.fetchJsonArray(url);
    if (first !== null || !retry) return first;

    await this.warmUpSession();
    return this.fetchJsonArray(url);
  }

  private async fetchJsonArray(url: string): Promise<unknown[] | null> {
    try {
      const response = await fetch(url, {
        credentials: "include",
        cache: "no-store",
        headers: {
          Accept: "application/json, text/plain, */*",
          "Accept-Language": "en-US,en;q=0.9",
        },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });

      if (!response.ok) return null;

      const data: unknown = await response.json();
      return Array.isArray(data) ? data : null;
    } catch (error) {
      console.warn("[atlas:earnings] NSE request failed", error);
      return null;
    }
  }

  private async warmUpSession(): Promise<void> {
    try {
      await fetch(NSE_HOME_URL, {
        credentials: "include",
        cache: "no-store",
        signal: AbortSignal.timeout(WARM_UP_TIMEOUT_MS),
      });
    } catch (error) {
      console.warn("[atlas:earnings] NSE warm-up failed", error);
    }
  }

  private async ensureAlarm(): Promise<void> {
    await chrome.alarms.create(ALARM_NAME, {
      periodInMinutes: REFRESH_MINUTES,
      delayInMinutes: 1,
    });
  }

  private readonly onAlarm = (alarm: chrome.alarms.Alarm) => {
    if (alarm.name !== ALARM_NAME) return;

    void this.read({ force: true }).catch((error: unknown) => {
      console.warn("[atlas:earnings] alarm refresh failed", error);
    });
  };
}

export const earningsService = new EarningsService();

export function installEarnings(): void {
  earningsService.install();
}
