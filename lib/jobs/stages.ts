import type { JobStatus } from "@/lib/db/schema";
import { quantityStillOut, type OutLateLineCounts } from "@/lib/jobs/out-late";
import { isLockingStatus } from "@/lib/jobs/status";

export const JOB_STAGES = ["plan", "truck", "strike", "billing"] as const;
export type JobStage = (typeof JOB_STAGES)[number];

export const JOB_STAGE_LABELS: Record<JobStage, string> = {
  plan: "Plan",
  truck: "On the truck",
  strike: "After strike",
  billing: "Billing",
};

/** Missing trucks and crew turn red once load-in is this close, as on Today. */
const SOON_MS = 7 * 24 * 60 * 60 * 1000;

export type StageLine = OutLateLineCounts & { quantityAssigned: number };

export type StageInput = {
  status: JobStatus;
  loadInStart: Date | null;
  loadOutStart: Date | null;
  loadOutEnd: Date | null;
  lines: readonly StageLine[];
  vehicleCount: number;
  crewPhases: readonly string[];
  now: Date;
};

export type StageCounts = {
  assigned: number;
  loaded: number;
  /** Pieces assigned but not on the truck yet. */
  toLoad: number;
  out: number;
  missing: number;
  damaged: number;
};

export function countPieces(lines: readonly StageLine[]): StageCounts {
  const counts: StageCounts = {
    assigned: 0,
    loaded: 0,
    toLoad: 0,
    out: 0,
    missing: 0,
    damaged: 0,
  };
  for (const line of lines) {
    counts.assigned += line.quantityAssigned;
    counts.loaded += line.quantityLoaded;
    counts.toLoad += Math.max(0, line.quantityAssigned - line.quantityLoaded);
    counts.out += quantityStillOut(line);
    counts.missing += line.quantityMissing;
    counts.damaged += line.quantityDamaged;
  }
  return counts;
}

export function pieces(n: number): string {
  return `${n} piece${n === 1 ? "" : "s"}`;
}

function reached(date: Date | null, now: Date): boolean {
  return date !== null && now.getTime() >= date.getTime();
}

/** Load-out has begun, or the job is closed, so goods should be coming back. */
export function strikeStarted(job: StageInput): boolean {
  return (
    job.status === "completed" ||
    job.status === "cancelled" ||
    reached(job.loadOutStart ?? job.loadOutEnd, job.now)
  );
}

/** Goods are out after they should be back. */
export function returnsOverdue(job: StageInput): boolean {
  if (countPieces(job.lines).out === 0) return false;
  return (
    job.status === "completed" ||
    job.status === "cancelled" ||
    reached(job.loadOutEnd, job.now)
  );
}

export function parseJobStage(raw: string | undefined): JobStage | null {
  return JOB_STAGES.find((stage) => stage === raw) ?? null;
}

/** The stage a job opens on when the link does not name one. */
export function currentJobStage(job: StageInput): JobStage {
  const { loaded, out } = countPieces(job.lines);
  if (out > 0 && strikeStarted(job)) return "strike";
  if (job.status === "completed") return "billing";
  if (!isLockingStatus(job.status)) return "plan";
  return loaded > 0 ? (strikeStarted(job) ? "strike" : "truck") : "plan";
}

export type MissingAssignments = { items: string[]; urgent: boolean };

/** Truck and crew an upcoming or ready job still needs. Not urgent once it is over. */
export function missingAssignments(job: StageInput): MissingAssignments {
  if (!isLockingStatus(job.status)) return { items: [], urgent: false };
  const items: string[] = [];
  if (job.vehicleCount === 0) items.push("a truck");
  if (!job.crewPhases.includes("LoadIn")) items.push("load-in crew");
  if (!job.crewPhases.includes("LoadOut")) items.push("load-out crew");
  const urgent =
    items.length > 0 &&
    job.loadInStart !== null &&
    job.loadInStart.getTime() - job.now.getTime() < SOON_MS &&
    !reached(job.loadOutEnd, job.now);
  return { items, urgent };
}

function joinWords(words: string[]): string {
  if (words.length < 2) return words.join("");
  return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

export type JobSituation = { text: string; problem: boolean };

/** One line under the job name: where it stands and what is left to do. */
export function jobSituation(job: StageInput): JobSituation | null {
  const { loaded, toLoad, out, missing, damaged } = countPieces(job.lines);

  if (out > 0 && returnsOverdue(job)) {
    return { text: `${pieces(out)} still out`, problem: true };
  }
  if (out > 0 && strikeStarted(job)) {
    return { text: `${pieces(out)} to check in`, problem: false };
  }
  if (loaded > 0 && out === 0 && strikeStarted(job)) {
    const lost = [
      missing > 0 ? `${missing} missing` : "",
      damaged > 0 ? `${damaged} damaged` : "",
    ].filter(Boolean);
    return lost.length > 0
      ? { text: `Checked in, ${joinWords(lost)}`, problem: true }
      : { text: "Everything is back", problem: false };
  }
  if (!isLockingStatus(job.status) || strikeStarted(job)) return null;

  const need = missingAssignments(job);
  const todo = [...need.items];
  if (toLoad > 0) todo.push(`${pieces(toLoad)} loaded`);
  if (todo.length > 0) {
    return { text: `Still needs ${joinWords(todo)}`, problem: need.urgent };
  }
  return {
    text:
      reached(job.loadInStart, job.now) && loaded > 0
        ? `${pieces(out)} out on the job`
        : "Everything is set",
    problem: false,
  };
}
