import { DEFAULT_TIME_ZONE, wallClockIn, wallClockToDate } from "@/lib/time/zone";

/** Add calendar days in America/New_York, preserving local wall time (DST-safe). */
export function addCalendarDaysInNy(date: Date, days: number): Date {
  const clock = wallClockIn(date, DEFAULT_TIME_ZONE);
  const shifted = new Date(
    Date.UTC(clock.year, clock.month - 1, clock.day + days)
  );
  return wallClockToDate({
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: clock.hour,
    minute: clock.minute,
    second: clock.second,
  }, DEFAULT_TIME_ZONE);
}

/** Set the NY calendar day from `YYYY-MM-DD`, preserving local wall time on `date`. */
export function setNyDateKeyPreservingTime(date: Date, dateKey: string): Date {
  const [year, month, day] = dateKey.split("-").map(Number);
  if (!year || !month || !day) {
    throw new Error("Invalid date key");
  }
  const clock = wallClockIn(date, DEFAULT_TIME_ZONE);
  return wallClockToDate({
    year,
    month,
    day,
    hour: clock.hour,
    minute: clock.minute,
    second: clock.second,
  }, DEFAULT_TIME_ZONE);
}