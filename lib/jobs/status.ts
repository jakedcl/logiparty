import type { JobStatus } from "@/lib/db/schema";

/**
 * What each job status means for the rest of the app. These are full
 * `Record<JobStatus, …>` maps on purpose: adding a status to the enum fails the
 * typecheck here until someone decides how it behaves.
 */

/** Whether a job in this status holds its inventory and vehicles. */
const HOLDS_LOCKS: Record<JobStatus, boolean> = {
  draft: false,
  upcoming: true,
  ready: true,
  completed: false,
  denied: false,
  cancelled: false,
};

export type JobListGroup = "active" | "denied" | "cancelled";

/** Which list a job shows in. Only "active" jobs are on calendars and Dispatch. */
const LIST_GROUP: Record<JobStatus, JobListGroup> = {
  draft: "active",
  upcoming: "active",
  ready: "active",
  completed: "active",
  denied: "denied",
  cancelled: "cancelled",
};

/** Chart and sort order. */
const ORDER: Record<JobStatus, number> = {
  draft: 0,
  upcoming: 1,
  ready: 2,
  completed: 3,
  denied: 4,
  cancelled: 5,
};

/** Canonical job status ordering for charts and filters. */
export const JOB_STATUS_ORDER = (Object.keys(ORDER) as JobStatus[]).sort(
  (a, b) => ORDER[a] - ORDER[b]
);

/** Statuses that hold inventory/fleet locks (SCHEMA lock model). */
export const LOCKING_JOB_STATUSES = JOB_STATUS_ORDER.filter(
  (s) => HOLDS_LOCKS[s]
);

/** Statuses kept off calendars and Dispatch. */
export const OFF_SCHEDULE_JOB_STATUSES = JOB_STATUS_ORDER.filter(
  (s) => LIST_GROUP[s] !== "active"
);

/** True for statuses whose inventory and vehicles are locked. */
export function isLockingStatus(status: string): boolean {
  return (LOCKING_JOB_STATUSES as readonly string[]).includes(status);
}

export function groupJobsForList<T extends { status: JobStatus }>(
  jobs: readonly T[]
): Record<JobListGroup, T[]> {
  const groups: Record<JobListGroup, T[]> = {
    active: [],
    denied: [],
    cancelled: [],
  };
  for (const job of jobs) groups[LIST_GROUP[job.status]].push(job);
  return groups;
}

/**
 * Statuses a manager can pick when editing a job. Cancelling has its own action
 * (it checks for goods still out), and a cancelled job stays cancelled.
 */
export function editableJobStatuses(current: JobStatus): JobStatus[] {
  if (current === "cancelled") return ["cancelled"];
  return JOB_STATUS_ORDER.filter((s) => s !== "cancelled");
}

export function assertStatusEditAllowed(from: JobStatus, to: JobStatus): void {
  if (editableJobStatuses(from).includes(to)) return;
  throw new Error(
    from === "cancelled"
      ? "A cancelled job can’t be reopened. Duplicate it to run it again."
      : "Use Cancel job to cancel a job."
  );
}

/** Cancelled jobs are closed: no new inventory, vehicles, crew or loading. */
export function assertJobNotCancelled(status: JobStatus): void {
  if (status === "cancelled") {
    throw new Error("This job is cancelled. Duplicate it to run it again.");
  }
}
