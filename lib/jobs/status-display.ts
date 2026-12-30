import type { JobStatus } from "@/lib/db/schema";
import { JOB_STATUS_ORDER } from "@/lib/jobs/status";

const LABELS: Record<JobStatus, string> = {
  draft: "Draft",
  upcoming: "Upcoming",
  ready: "Ready",
  completed: "Completed",
  denied: "Denied",
  cancelled: "Cancelled",
};

/** Solid fills for report bars (readable at a glance on a neutral track). */
const BAR_CLASSES: Record<JobStatus, string> = {
  draft: "bg-[#c9a227]",
  upcoming: "bg-[#2563eb]",
  ready: "bg-[#16a34a]",
  completed: "bg-[#475569]",
  denied: "bg-[#dc2626]",
  cancelled: "bg-[#94a3b8]",
};

/** Look up a status that arrives as plain text; undefined if unknown. */
function byStatus(map: Record<JobStatus, string>, status: string) {
  return (map as Record<string, string | undefined>)[status.toLowerCase()];
}

export function jobStatusLabel(status: string): string {
  return byStatus(LABELS, status) ?? status;
}

export function sortJobStatusCounts<T extends { status: string }>(
  rows: T[]
): T[] {
  const rank = new Map(JOB_STATUS_ORDER.map((s, i) => [s, i]));
  return [...rows].sort(
    (a, b) => (rank.get(a.status as JobStatus) ?? 99) - (rank.get(b.status as JobStatus) ?? 99)
  );
}

export function jobStatusBarClass(status: string): string {
  return byStatus(BAR_CLASSES, status) ?? "bg-[var(--primary)]";
}
