/**
 * Workspace time zone helpers.
 *
 * Staff type wall-clock times ("8:00 PM") into `datetime-local` inputs, and the
 * server (UTC on Vercel) must not read them with its own clock. Every job time
 * is entered and shown in the workspace's zone and stored as an instant, so an
 * 8 PM Eastern job is 01:00 UTC the next day in the database, lands on the
 * right calendar square, and lock windows compare against the real time.
 *
 * Every function takes the zone explicitly, with no default, so a caller can't
 * forget it. Get it from `getOrgTimeZone(orgId)`.
 */

/** Zone for new workspaces and for the demo's sample data. */
export const DEFAULT_TIME_ZONE = "America/New_York";

/** Zones offered in Settings. `isTimeZone` accepts any valid IANA name. */
export const TIME_ZONE_OPTIONS: { value: string; label: string }[] = [
  { value: "America/New_York", label: "Eastern (New York)" },
  { value: "America/Chicago", label: "Central (Chicago)" },
  { value: "America/Denver", label: "Mountain (Denver)" },
  { value: "America/Phoenix", label: "Arizona (Phoenix)" },
  { value: "America/Los_Angeles", label: "Pacific (Los Angeles)" },
  { value: "America/Anchorage", label: "Alaska (Anchorage)" },
  { value: "Pacific/Honolulu", label: "Hawaii (Honolulu)" },
  { value: "America/Puerto_Rico", label: "Atlantic (Puerto Rico)" },
  { value: "America/Halifax", label: "Atlantic (Halifax)" },
  { value: "Europe/London", label: "United Kingdom (London)" },
];

/** True for a zone name this runtime can format with. */
export function isTimeZone(value: string): boolean {
  if (!/^[A-Za-z]+(?:[/_+-][A-Za-z0-9]+)+$/.test(value)) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export function timeZoneLabel(value: string): string {
  return TIME_ZONE_OPTIONS.find((o) => o.value === value)?.label ?? value;
}

type WallClock = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

const partsFormatters = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(timeZone: string): Intl.DateTimeFormat {
  let f = partsFormatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    partsFormatters.set(timeZone, f);
  }
  return f;
}

/** The wall-clock reading of `date` in `timeZone`. */
export function wallClockIn(date: Date, timeZone: string): WallClock {
  const out: Record<string, number> = {};
  for (const part of partsFormatter(timeZone).formatToParts(date)) {
    if (part.type !== "literal") out[part.type] = Number(part.value);
  }
  return {
    year: out.year,
    month: out.month,
    day: out.day,
    hour: out.hour,
    minute: out.minute,
    second: out.second,
  };
}

/** Milliseconds `timeZone` is ahead of UTC at `date` (−5h or −4h for New York). */
function offsetMs(date: Date, timeZone: string): number {
  const w = wallClockIn(date, timeZone);
  const asUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/**
 * The instant when the clock in `timeZone` reads this wall time. Handles DST:
 * a time skipped by spring-forward moves an hour later, and a repeated
 * fall-back time resolves to its first occurrence.
 */
export function wallClockToDate(
  w: Omit<WallClock, "second"> & { second?: number },
  timeZone: string
): Date {
  const guess = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second ?? 0);
  const first = offsetMs(new Date(guess), timeZone);
  const t1 = guess - first;
  const second = offsetMs(new Date(t1), timeZone);
  if (second === first) return new Date(t1);
  // The offset changes between the guess and the answer (a DST switch day).
  // Use the candidate whose clock really reads this time; if neither does, the
  // time was skipped, and t1 is the reading an hour later.
  const t2 = guess - second;
  const reads = (t: number) => {
    const back = wallClockIn(new Date(t), timeZone);
    return back.hour === w.hour && back.minute === w.minute && back.day === w.day;
  };
  if (reads(t2) && !reads(t1)) return new Date(t2);
  return new Date(t1);
}

const LOCAL_DATETIME_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

/**
 * Reads a `datetime-local` value ("2026-12-10T20:00") as a time in
 * `timeZone`. A full ISO string with `Z` or an offset is taken as-is.
 * Returns null for anything else, including days that don't exist.
 */
export function parseDateTimeLocal(
  value: string,
  timeZone: string
): Date | null {
  const m = LOCAL_DATETIME_RE.exec(value.trim());
  if (!m) {
    if (/(?:Z|[+-]\d{2}:?\d{2})$/.test(value.trim())) {
      const d = new Date(value);
      return Number.isNaN(d.getTime()) ? null : d;
    }
    return null;
  }
  const [year, month, day, hour, minute] = m.slice(1, 6).map(Number);
  const second = m[6] ? Number(m[6]) : 0;
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day ||
    hour > 23 ||
    minute > 59 ||
    second > 59
  ) {
    return null;
  }
  return wallClockToDate({ year, month, day, hour, minute, second }, timeZone);
}

const pad = (n: number) => String(n).padStart(2, "0");

/** "YYYY-MM-DD" of `date` in `timeZone`. */
export function dateKeyIn(date: Date, timeZone: string): string {
  const w = wallClockIn(date, timeZone);
  return `${w.year}-${pad(w.month)}-${pad(w.day)}`;
}

/** Value for a `datetime-local` input showing `date` in `timeZone`. */
export function toDateTimeLocalValue(
  date: Date | null | undefined,
  timeZone: string
): string {
  if (!date) return "";
  const w = wallClockIn(date, timeZone);
  return `${w.year}-${pad(w.month)}-${pad(w.day)}T${pad(w.hour)}:${pad(w.minute)}`;
}

/** Add calendar days to a "YYYY-MM-DD" key. Plain dates, so no zone is involved. */
export function addDaysToDateKey(dateKey: string, days: number): string {
  const [year, month, day] = dateKey.split("-").map(Number);
  if (!year || !month || !day) throw new Error("Invalid date key");
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}
