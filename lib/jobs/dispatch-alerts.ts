import type { DispatchEvent, DispatchEventKind } from "@/lib/jobs/dispatch";
import { isLockingStatus } from "@/lib/jobs/status";

/** Jobs that still need a truck or crew are the ones holding locks. */
export const isDispatchAlertStatus = isLockingStatus;

export type DispatchProblemKind =
  | "missing_truck"
  | "missing_crew"
  | "truck_overlap";

export type DispatchProblem = {
  id: string;
  kind: DispatchProblemKind;
  jobId: string;
  jobName: string;
  runKind: DispatchEventKind;
  /** Shown under the run it belongs to, so it leaves the job name out. */
  message: string;
};

export type DispatchAlertEvent = Pick<
  DispatchEvent,
  "jobId" | "jobName" | "jobStatus" | "kind" | "at" | "trucks" | "crewCount"
>;

export type FleetOverlapAssignment = {
  jobId: string;
  jobName: string;
  jobStatus: string;
  vehicleId: string;
  vehicleName: string;
  jobStart: Date | null;
  jobEnd: Date | null;
  loadInStart: Date | null;
  loadOutEnd: Date | null;
};

/** Half-open windows: touching endpoints do not count as overlap. */
export function loadWindowsOverlap(
  a: { start: Date; end: Date },
  b: { start: Date; end: Date }
): boolean {
  return a.start.getTime() < b.end.getTime() && b.start.getTime() < a.end.getTime();
}

/** Same load window crew availability uses: load-in start through load-out end. */
export function dispatchLoadWindow(job: {
  jobStart: Date | null;
  jobEnd: Date | null;
  loadInStart: Date | null;
  loadOutEnd: Date | null;
}): { start: Date; end: Date } | null {
  const start = job.loadInStart ?? job.jobStart;
  const end = job.loadOutEnd ?? job.jobEnd;
  if (!start || !end) return null;
  return { start, end };
}

function eventTime(at: Date | string): number {
  return typeof at === "string" ? new Date(at).getTime() : at.getTime();
}

function earliestRunByJobId(
  events: DispatchAlertEvent[]
): Map<string, DispatchAlertEvent> {
  const byJob = new Map<string, DispatchAlertEvent>();
  for (const event of events) {
    if (!isDispatchAlertStatus(event.jobStatus)) continue;
    const current = byJob.get(event.jobId);
    if (!current || eventTime(event.at) < eventTime(current.at)) {
      byJob.set(event.jobId, event);
    }
  }
  return byJob;
}

function missingAssignmentProblems(
  events: DispatchAlertEvent[]
): DispatchProblem[] {
  const problems: DispatchProblem[] = [];
  const seenTruck = new Set<string>();
  const seenCrew = new Set<string>();

  const ordered = [...events].sort(
    (a, b) => eventTime(a.at) - eventTime(b.at)
  );

  for (const event of ordered) {
    if (!isDispatchAlertStatus(event.jobStatus)) continue;

    if (event.trucks.length === 0 && !seenTruck.has(event.jobId)) {
      seenTruck.add(event.jobId);
      problems.push({
        id: `missing-truck-${event.jobId}`,
        kind: "missing_truck",
        jobId: event.jobId,
        jobName: event.jobName,
        runKind: event.kind,
        message: "No truck",
      });
    }

    if (event.crewCount <= 0 && !seenCrew.has(event.jobId)) {
      seenCrew.add(event.jobId);
      problems.push({
        id: `missing-crew-${event.jobId}`,
        kind: "missing_crew",
        jobId: event.jobId,
        jobName: event.jobName,
        runKind: event.kind,
        message: "No crew",
      });
    }
  }

  return problems;
}

function overlapProblems(
  events: DispatchAlertEvent[],
  assignments: FleetOverlapAssignment[]
): DispatchProblem[] {
  const dispatchRuns = earliestRunByJobId(events);
  if (dispatchRuns.size === 0) return [];

  const byVehicle = new Map<string, FleetOverlapAssignment[]>();
  for (const row of assignments) {
    if (!isDispatchAlertStatus(row.jobStatus)) continue;
    const list = byVehicle.get(row.vehicleId) ?? [];
    list.push(row);
    byVehicle.set(row.vehicleId, list);
  }

  const problems: DispatchProblem[] = [];

  for (const rows of byVehicle.values()) {
    const uniqueJobs = new Map<string, FleetOverlapAssignment>();
    for (const row of rows) uniqueJobs.set(row.jobId, row);
    const jobs = [...uniqueJobs.values()];
    if (jobs.length < 2) continue;

    const parent = new Map<string, string>();
    const find = (id: string): string => {
      const next = parent.get(id) ?? id;
      if (next !== id) {
        const root = find(next);
        parent.set(id, root);
        return root;
      }
      return id;
    };
    const union = (a: string, b: string) => {
      const ra = find(a);
      const rb = find(b);
      if (ra !== rb) parent.set(ra, rb);
    };

    for (let i = 0; i < jobs.length; i++) {
      const windowA = dispatchLoadWindow(jobs[i]);
      if (!windowA) continue;
      for (let j = i + 1; j < jobs.length; j++) {
        const windowB = dispatchLoadWindow(jobs[j]);
        if (!windowB) continue;
        if (loadWindowsOverlap(windowA, windowB)) {
          union(jobs[i].jobId, jobs[j].jobId);
        }
      }
    }

    const clusters = new Map<string, FleetOverlapAssignment[]>();
    for (const job of jobs) {
      const root = find(job.jobId);
      const list = clusters.get(root) ?? [];
      list.push(job);
      clusters.set(root, list);
    }

    for (const cluster of clusters.values()) {
      if (cluster.length < 2) continue;
      const onBoard = cluster
        .map((job) => dispatchRuns.get(job.jobId))
        .filter((event): event is DispatchAlertEvent => Boolean(event))
        .sort((a, b) => eventTime(a.at) - eventTime(b.at));
      const target = onBoard[0];
      if (!target) continue;

      const others = cluster
        .filter((job) => job.jobId !== target.jobId)
        .map((job) => job.jobName)
        .sort((a, b) => a.localeCompare(b));
      const vehicleName = cluster[0].vehicleName;
      problems.push({
        id: `truck-overlap-${cluster[0].vehicleId}-${cluster
          .map((job) => job.jobId)
          .sort()
          .join("-")}`,
        kind: "truck_overlap",
        jobId: target.jobId,
        jobName: target.jobName,
        runKind: target.kind,
        message: `${vehicleName} is also on ${others.join(" and ")}`,
      });
    }
  }

  problems.sort((a, b) => a.message.localeCompare(b.message));
  return problems;
}

/**
 * Read-only warnings for the runs on the Today page. Each problem shows once,
 * on the earliest run it affects. Empty when every upcoming/ready run has a truck and crew, and no shared
 * truck sits on overlapping load windows.
 */
export function buildDispatchProblems(args: {
  events: DispatchAlertEvent[];
  overlapAssignments?: FleetOverlapAssignment[];
}): DispatchProblem[] {
  const missing = missingAssignmentProblems(args.events);
  const overlaps = overlapProblems(
    args.events,
    args.overlapAssignments ?? []
  );
  return [...missing, ...overlaps];
}

/** Matches a problem to the run it is shown under. */
export function dispatchRunKey(run: {
  jobId: string;
  kind: DispatchEventKind;
}): string {
  return `${run.jobId}:${run.kind}`;
}

export function groupProblemsByRun(
  problems: DispatchProblem[]
): Map<string, DispatchProblem[]> {
  const byRun = new Map<string, DispatchProblem[]>();
  for (const problem of problems) {
    const key = dispatchRunKey({ jobId: problem.jobId, kind: problem.runKind });
    byRun.set(key, [...(byRun.get(key) ?? []), problem]);
  }
  return byRun;
}

/** "3 runs today, 1 to fix" */
export function dispatchHeadline(
  runCount: number,
  toFixCount: number,
  day: string
): string {
  if (runCount === 0) return `No runs ${day}`;
  const runs = `${runCount} run${runCount === 1 ? "" : "s"} ${day}`;
  return toFixCount > 0 ? `${runs}, ${toFixCount} to fix` : runs;
}
