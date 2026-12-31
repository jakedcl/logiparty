import type { JobStatus } from "@/lib/db/schema";
import { formatShortWeekdayDate } from "@/lib/format/date";
import { dateKeyIn } from "@/lib/time/zone";

export type ShiftJob = {
  id: string;
  name: string;
  status: JobStatus;
  clientCompanyName: string;
  phases: readonly string[];
  piecesOut: number;
  loadInStart: Date | null;
  loadInEnd: Date | null;
  loadOutStart: Date | null;
  loadOutEnd: Date | null;
};

export type MyShift<T extends ShiftJob = ShiftJob> = {
  key: string;
  job: T;
  phase: string;
  start: Date | null;
  end: Date | null;
};

const DAY_MS = 24 * 60 * 60 * 1000;

function shiftOver(shift: MyShift, now: Date): boolean {
  if (shift.job.status === "completed") return true;
  if (shift.end) return shift.end < now;
  // No end time: give it a day before calling it done.
  return shift.start !== null && now.getTime() - shift.start.getTime() > DAY_MS;
}

/** Soonest first; shifts without a time go last. */
function byStart(a: MyShift, b: MyShift): number {
  const at = (s: MyShift) => (s.start ?? s.end)?.getTime() ?? Infinity;
  const [x, y] = [at(a), at(b)];
  return x === y ? a.job.name.localeCompare(b.job.name) : x - y;
}

/** The job is over but its items were never checked back in. */
function itemsLeftOut(job: ShiftJob, now: Date): boolean {
  return (
    job.piecesOut > 0 &&
    (job.status === "completed" ||
      (job.loadOutEnd !== null && job.loadOutEnd <= now))
  );
}

/**
 * One entry per job and shift, split by whether the person still has to go.
 * `leftOut` holds finished jobs with items still out, for people who can check
 * them in; pass `canCount` false and they stay under past.
 */
export function groupMyShifts<T extends ShiftJob>(
  jobs: readonly T[],
  now: Date,
  canCount: boolean
): {
  next: MyShift<T>[];
  past: MyShift<T>[];
  off: MyShift<T>[];
  leftOut: T[];
} {
  const leftOut: T[] = [];
  const next: MyShift<T>[] = [];
  const past: MyShift<T>[] = [];
  const off: MyShift<T>[] = [];
  for (const job of jobs) {
    const calledOff = job.status === "cancelled" || job.status === "denied";
    if (canCount && !calledOff && itemsLeftOut(job, now)) {
      leftOut.push(job);
      continue;
    }
    for (const phase of job.phases) {
      const out = phase === "LoadOut";
      const shift: MyShift<T> = {
        key: `${job.id}-${phase}`,
        job,
        phase,
        start: out ? job.loadOutStart : job.loadInStart,
        end: out ? job.loadOutEnd : job.loadInEnd,
      };
      if (calledOff) off.push(shift);
      else (shiftOver(shift, now) ? past : next).push(shift);
    }
  }
  next.sort(byStart);
  past.sort((a, b) => byStart(b, a));
  off.sort((a, b) => byStart(b, a));
  return { next, past, off, leftOut };
}

/** The page heading: what is next for this person. */
export function shiftsHeading(
  next: readonly MyShift[],
  now: Date,
  timeZone: string
): string {
  if (next.length === 0) return "No shifts coming up";
  const today = dateKeyIn(now, timeZone);
  // A shift that began yesterday and is still running counts as today's.
  const todays = next.filter(
    (s) => s.start && dateKeyIn(s.start, timeZone) <= today
  ).length;
  if (todays > 0) return `${todays} shift${todays === 1 ? "" : "s"} today`;
  const first = next[0].start;
  return first
    ? `Next shift ${formatShortWeekdayDate(first, timeZone)}`
    : "Your next shift has no time yet";
}
