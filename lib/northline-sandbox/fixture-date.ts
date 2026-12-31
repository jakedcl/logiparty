import { DEFAULT_TIME_ZONE, wallClockIn, wallClockToDate } from "@/lib/time/zone";

/**
 * Instant `days` after the fixture reference, in New York local time.
 * When `localHour` is set, minutes and seconds are zeroed.
 */
export function fixtureDate(
  reference: Date,
  days: number,
  localHour?: number
): Date {
  const clock = wallClockIn(reference, DEFAULT_TIME_ZONE);
  const civilDay = new Date(
    Date.UTC(clock.year, clock.month - 1, clock.day + days)
  );
  const date = wallClockToDate({
    year: civilDay.getUTCFullYear(),
    month: civilDay.getUTCMonth() + 1,
    day: civilDay.getUTCDate(),
    hour: localHour ?? clock.hour,
    minute: localHour === undefined ? clock.minute : 0,
    second: localHour === undefined ? clock.second : 0,
  }, DEFAULT_TIME_ZONE);
  if (localHour === undefined) {
    date.setUTCMilliseconds(reference.getUTCMilliseconds());
  }
  return date;
}

/** Previous calendar month in New York, as `YYYY-MM`. */
export function previousMonthKey(reference: Date): string {
  const clock = wallClockIn(reference, DEFAULT_TIME_ZONE);
  const prev = new Date(Date.UTC(clock.year, clock.month - 2, 1));
  const year = prev.getUTCFullYear();
  const month = String(prev.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

/** Last calendar day of the previous New York month, as `YYYY-MM-DD`. */
export function previousMonthLastDayKey(reference: Date): string {
  const clock = wallClockIn(reference, DEFAULT_TIME_ZONE);
  const last = new Date(Date.UTC(clock.year, clock.month - 1, 0));
  const year = last.getUTCFullYear();
  const month = String(last.getUTCMonth() + 1).padStart(2, "0");
  const day = String(last.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function monthLabel(monthKey: string): string {
  const [year, month] = monthKey.split("-").map(Number);
  return new Date(Date.UTC(year!, month! - 1, 1)).toLocaleString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}
