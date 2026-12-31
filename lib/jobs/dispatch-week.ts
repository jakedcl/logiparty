import {
  dispatchDayKeys,
  startOfBusinessDay,
} from "@/lib/jobs/dispatch";
import { addDaysToDateKey } from "@/lib/time/zone";

const WEEK_LENGTH = 7;

/** Next 7 calendar days in `timeZone`, starting today. */
export function dispatchWeekDayKeys(
  now: Date,
  timeZone: string
): string[] {
  const { todayKey } = dispatchDayKeys(now, timeZone);
  return Array.from({ length: WEEK_LENGTH }, (_, i) =>
    addDaysToDateKey(todayKey, i)
  );
}

/** Query window: [start of today, start of the day after the 7th day) in `timeZone`. */
export function dispatchWeekQueryWindow(
  now: Date,
  timeZone: string
): {
  todayKey: string;
  dayKeys: string[];
  rangeStart: Date;
  rangeEndExclusive: Date;
} {
  const dayKeys = dispatchWeekDayKeys(now, timeZone);
  const todayKey = dayKeys[0];
  const rangeStart = startOfBusinessDay(todayKey, timeZone);
  const rangeEndExclusive = startOfBusinessDay(
    addDaysToDateKey(dayKeys[dayKeys.length - 1], 1),
    timeZone
  );
  return { todayKey, dayKeys, rangeStart, rangeEndExclusive };
}

/** Jobs calendar month view, opened on one day. */
export function jobsCalendarDayHref(dayKey: string): string {
  const month = dayKey.slice(0, 7);
  const params = new URLSearchParams({
    view: "calendar",
    month,
    date: dayKey,
  });
  return `/dashboard/jobs?${params.toString()}`;
}
