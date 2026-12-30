import { formatShortWeekdayDate } from "@/lib/format/date";
import { addNyCalendarDaysToKey, startOfBusinessDay } from "@/lib/jobs/dispatch";
import { dispatchWeekDayKeys } from "@/lib/jobs/dispatch-week";
import { dateKeyIn } from "@/lib/time/zone";

export type ScheduledJob = {
  jobStart: Date | null;
  jobEnd: Date | null;
  loadOutEnd: Date | null;
};

/**
 * When a started job stops counting as under way: the later of its job end and
 * load-out end, or the end of its New York start day when neither is set.
 */
function scheduledEnd(jobStart: Date, job: ScheduledJob): number {
  const ends = [job.jobEnd, job.loadOutEnd].flatMap((d) =>
    d ? [d.getTime()] : []
  );
  return ends.length > 0
    ? Math.max(...ends)
    : startOfBusinessDay(
        addNyCalendarDaysToKey(dateKeyIn(jobStart), 1)
      ).getTime();
}

/** Sorts upcoming and ready jobs by where `now` falls in their dates. */
export function summarizeSchedule<T extends ScheduledJob>(
  activeJobs: T[],
  now: Date
) {
  const weekKeys = new Set(dispatchWeekDayKeys(now));
  let next: { job: T; start: Date } | null = null;
  let thisWeek = 0;
  let underWay = 0;
  let overdue = 0;

  for (const job of activeJobs) {
    const start = job.jobStart;
    if (!start) continue;
    if (start >= now) {
      if (!next || start < next.start) next = { job, start };
      if (weekKeys.has(dateKeyIn(start))) thisWeek += 1;
    } else if (scheduledEnd(start, job) >= now.getTime()) {
      underWay += 1;
    } else {
      overdue += 1;
    }
  }
  return { next, thisWeek, underWay, overdue };
}

/**
 * Footer for the active jobs card. "next" is always from `now` on; jobs whose
 * dates have passed are only mentioned when there is nothing else to show.
 */
export function activeJobsFooter(activeJobs: ScheduledJob[], now: Date): string {
  const { next, thisWeek, underWay, overdue } = summarizeSchedule(
    activeJobs,
    now
  );
  const parts: string[] = [];
  if (underWay > 0) parts.push(`${underWay} under way`);
  if (thisWeek > 0) parts.push(`${thisWeek} this week`);
  if (next) {
    const isToday = dateKeyIn(next.start) === dateKeyIn(now);
    parts.push(`next ${isToday ? "today" : formatShortWeekdayDate(next.start)}`);
  }
  if (parts.length > 0) return parts.join(" · ");
  if (overdue > 0) return `${overdue} past end date`;
  return `${activeJobs.length} upcoming or ready`;
}
