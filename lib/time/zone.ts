/**
 * Business time zone helpers.
 *
 * Staff type wall-clock times ("8:00 PM") into `datetime-local` inputs, and the
 * server (UTC on Vercel) must not read them with its own clock. Every job time
 * is entered, stored and shown as an instant in one business zone, so an 8 PM
 * Eastern job is 01:00 UTC the next day in the database, lands on the right
 * calendar square, and lock windows compare against the real time.
 *
 * Logiparty has no per-org time zone yet; every tenant is in New York. If that
 * changes, pass the org's zone into these functions instead of the default.
 */
export const BUSINESS_TIME_ZONE = "America/New_York";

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
export function wallClockIn(date: Date, timeZone = BUSINESS_TIME_ZONE): WallClock {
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
  timeZone = BUSINESS_TIME_ZONE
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
 * Reads a `datetime-local` value ("2026-12-10T20:00") as a time in the
 * business zone. A full ISO string with `Z` or an offset is taken as-is.
 * Returns null for anything else, including days that don't exist.
 */
export function parseDateTimeLocal(
  value: string,
  timeZone = BUSINESS_TIME_ZONE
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

/** "YYYY-MM-DD" of `date` in the business zone. */
export function dateKeyIn(date: Date, timeZone = BUSINESS_TIME_ZONE): string {
  const w = wallClockIn(date, timeZone);
  return `${w.year}-${pad(w.month)}-${pad(w.day)}`;
}

/** Value for a `datetime-local` input showing `date` in the business zone. */
export function toDateTimeLocalValue(
  date: Date | null | undefined,
  timeZone = BUSINESS_TIME_ZONE
): string {
  if (!date) return "";
  const w = wallClockIn(date, timeZone);
  return `${w.year}-${pad(w.month)}-${pad(w.day)}T${pad(w.hour)}:${pad(w.minute)}`;
}
