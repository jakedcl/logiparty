import { and, eq, gte, lt, notInArray, or } from "drizzle-orm";
import { canManageJobs } from "@/lib/auth/permissions";
import { withOrgQuery } from "@/lib/db";
import { jobs } from "@/lib/db/schema";
import {
  dispatchDayKeys,
  startOfBusinessDay,
} from "@/lib/jobs/dispatch";
import { OFF_SCHEDULE_JOB_STATUSES } from "@/lib/jobs/status";
import { requireSession } from "@/lib/org/context";
import { getOrgTimeZone } from "@/lib/org/time-zone";
import { addDaysToDateKey, dateKeyIn } from "@/lib/time/zone";

export type DispatchWeekJobTimes = {
  loadInStart: Date | null;
  loadOutStart: Date | null;
};

export type DispatchWeekDayCount = {
  dayKey: string;
  loadInCount: number;
  loadOutCount: number;
};

export type DispatchWeekPayload = {
  todayKey: string;
  days: DispatchWeekDayCount[];
};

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

/**
 * Count load-ins and load-outs per day in `timeZone`. Same event rule as Dispatch:
 * a run lands on the workspace day of `load_in_start` or `load_out_start`.
 */
export function countDispatchWeekDays(
  jobs: DispatchWeekJobTimes[],
  dayKeys: string[],
  timeZone: string
): DispatchWeekDayCount[] {
  const counts = new Map<string, DispatchWeekDayCount>(
    dayKeys.map((dayKey) => [
      dayKey,
      { dayKey, loadInCount: 0, loadOutCount: 0 },
    ])
  );

  for (const job of jobs) {
    if (job.loadInStart) {
      const row = counts.get(dateKeyIn(job.loadInStart, timeZone));
      if (row) row.loadInCount += 1;
    }
    if (job.loadOutStart) {
      const row = counts.get(dateKeyIn(job.loadOutStart, timeZone));
      if (row) row.loadOutCount += 1;
    }
  }

  return dayKeys.map((dayKey) => counts.get(dayKey)!);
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

export function jobsCalendarMonthHref(dayKey: string): string {
  const params = new URLSearchParams({
    view: "calendar",
    month: dayKey.slice(0, 7),
  });
  return `/dashboard/jobs?${params.toString()}`;
}

/**
 * Load-in / load-out counts for the next 7 days in the workspace zone.
 * Same jobs table and status filter as `loadDispatch`.
 */
export async function loadDispatchWeek(
  orgId: string,
  now: Date = new Date()
): Promise<DispatchWeekPayload> {
  const session = await requireSession();
  if (!canManageJobs(session.user) || session.user.orgId !== orgId) {
    throw new Error("Forbidden");
  }

  const timeZone = await getOrgTimeZone(orgId);
  const { todayKey, dayKeys, rangeStart, rangeEndExclusive } =
    dispatchWeekQueryWindow(now, timeZone);

  const jobRows = await withOrgQuery<DispatchWeekJobTimes[]>(orgId, (database) =>
    database
      .select({
        loadInStart: jobs.loadInStart,
        loadOutStart: jobs.loadOutStart,
      })
      .from(jobs)
      .where(
        and(
          eq(jobs.orgId, orgId),
          notInArray(jobs.status, OFF_SCHEDULE_JOB_STATUSES),
          or(
            and(
              gte(jobs.loadInStart, rangeStart),
              lt(jobs.loadInStart, rangeEndExclusive)
            ),
            and(
              gte(jobs.loadOutStart, rangeStart),
              lt(jobs.loadOutStart, rangeEndExclusive)
            )
          )
        )
      )
  );

  return {
    todayKey,
    days: countDispatchWeekDays(jobRows, dayKeys, timeZone),
  };
}
