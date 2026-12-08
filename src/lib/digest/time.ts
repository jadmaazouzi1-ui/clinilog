// Time zone and week logic for the digest. Pure: uses Intl only.

export const DEFAULT_TIMEZONE = "America/New_York";
export const DEFAULT_SEND_DAY = 0; // Sunday
export const DEFAULT_SEND_HOUR = 18; // 6 PM
/** Hours after the chosen time a missed send may still go out the same day. */
export const CATCH_UP_HOURS = 6;

export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

export function isValidTimezone(tz: unknown): tz is string {
  if (typeof tz !== "string" || tz.length === 0 || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function safeTimezone(tz: unknown): string {
  return isValidTimezone(tz) ? tz : DEFAULT_TIMEZONE;
}

export interface LocalParts {
  year: number;
  month: number; // 1-12
  day: number;
  weekday: number; // 0 = Sunday
  hour: number; // 0-23
}

const WEEKDAY: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** The wall-clock date and hour in a time zone at an instant. */
export function localParts(now: Date, tz: string): LocalParts {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: safeTimezone(tz),
    year: "numeric",
    month: "numeric",
    day: "numeric",
    weekday: "short",
    hour: "numeric",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    weekday: WEEKDAY[get("weekday")] ?? 0,
    hour: Number(get("hour")) % 24,
  };
}

/** ISO 8601 week of a calendar date, as "2026-W49". */
export function isoWeekKey(year: number, month: number, day: number): string {
  const d = new Date(Date.UTC(year, month - 1, day));
  const dow = d.getUTCDay() || 7; // Monday 1 .. Sunday 7
  d.setUTCDate(d.getUTCDate() + 4 - dow); // Thursday of this week
  const isoYear = d.getUTCFullYear();
  const jan1 = new Date(Date.UTC(isoYear, 0, 1));
  const week = Math.ceil(((d.getTime() - jan1.getTime()) / 86_400_000 + 1) / 7);
  return `${isoYear}-W${String(week).padStart(2, "0")}`;
}

/**
 * The week a send belongs to, from the user's local date. A Sunday digest
 * closes the ISO week (Monday to Sunday), so it shares a key with the rest
 * of that week and a rerun the same week finds the existing row.
 */
export function digestWeekKey(now: Date, tz: string): string {
  const p = localParts(now, tz);
  return isoWeekKey(p.year, p.month, p.day);
}

/** True in the user's chosen hour and the catch-up hours after it, on their chosen day. */
export function isDue(now: Date, prefs: { timezone: string; send_day: number; send_hour: number }): boolean {
  const p = localParts(now, prefs.timezone);
  if (p.weekday !== prefs.send_day) return false;
  return p.hour >= prefs.send_hour && p.hour < Math.min(24, prefs.send_hour + CATCH_UP_HOURS);
}

export function hourLabel(h: number): string {
  if (h === 0) return "12 AM";
  if (h === 12) return "12 PM";
  return h < 12 ? `${h} AM` : `${h - 12} PM`;
}
