import type { DispatchEvent, DispatchEventKind } from "@/lib/jobs/dispatch";

/** Statuses that still need a truck or crew on the dispatch board. */
const ALERT_JOB_STATUSES = new Set(["upcoming", "ready"]);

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
  summary: string;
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

export function isDispatchAlertStatus(status: string): boolean {
  return ALERT_JOB_STATUSES.has(status);
}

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
        summary: `${event.jobName} has no truck`,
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
        summary: `${event.jobName} has no crew`,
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

      const names = cluster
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
        summary: `${vehicleName} overlaps on ${names.join(" and ")}`,
      });
    }
  }

  problems.sort((a, b) => a.summary.localeCompare(b.summary));
  return problems;
}

/**
 * Read-only dispatch warnings for today/tomorrow.
 * Empty when every upcoming/ready run has a truck and crew, and no shared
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

export function dispatchProblemsHeadline(count: number): string {
  if (count === 1) return "1 thing to fix";
  return `${count} things to fix`;
}
