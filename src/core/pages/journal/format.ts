const IST = "Asia/Kolkata";

const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

const dateTime = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: IST,
});

const calendarDate = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: IST,
});

const executionTime = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: IST,
});

const timeOnly = new Intl.DateTimeFormat("en-IN", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: IST,
});

export function formatMoney(value: number): string {
  if (!Number.isFinite(value)) return "—";
  return currency.format(value);
}

export function formatSignedMoney(value: number): string {
  if (!Number.isFinite(value)) return "—";
  const sign = value > 0 ? "+" : "";
  return `${sign}${currency.format(value)}`;
}

export function formatPrice(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return value.toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

export function formatSignedPercent(value: number): string {
  if (!Number.isFinite(value)) return "—";
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(2)}%`;
}

export function formatDuration(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms) || ms < 0) return "—";

  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return "<1m";

  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const remaining = minutes % 60;

  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${remaining}m`;
  return `${remaining}m`;
}

export function formatTimestamp(epochMs: number): string {
  return dateTime.format(new Date(epochMs));
}

export function formatClock(epochMs: number): string {
  return timeOnly.format(new Date(epochMs));
}

/** Date and time with the year, for consolidated order legs. */
export function formatExecutionTime(epochMs: number): string {
  return executionTime.format(new Date(epochMs));
}

/** A `YYYY-MM-DD` IST calendar date, for the custom range label. */
export function formatCalendarDate(value: string): string {
  const parsed = fromIstInputValue(`${value}T12:00`);
  return parsed === null ? value : calendarDate.format(new Date(parsed));
}

/** `up` and `down` are presentation tones, not business states. */
export function toneOf(value: number | null): "up" | "down" | "flat" {
  if (value === null || !Number.isFinite(value) || value === 0) return "flat";
  return value > 0 ? "up" : "down";
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/** Value for an `<input type="datetime-local">`, rendered in IST. */
export function toIstInputValue(epochMs: number): string {
  const shifted = new Date(epochMs + IST_OFFSET_MS);
  const date = `${shifted.getUTCFullYear()}-${pad2(shifted.getUTCMonth() + 1)}-${pad2(shifted.getUTCDate())}`;
  const time = `${pad2(shifted.getUTCHours())}:${pad2(shifted.getUTCMinutes())}`;
  return `${date}T${time}`;
}

/** Reads a `datetime-local` value as IST and returns epoch milliseconds. */
export function fromIstInputValue(value: string): number | null {
  if (value === "") return null;
  const withSeconds = value.length === 16 ? `${value}:00` : value;
  const parsed = Date.parse(`${withSeconds}+05:30`);
  return Number.isNaN(parsed) ? null : parsed;
}
