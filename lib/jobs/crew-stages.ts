import {
  countPieces,
  pieces,
  returnsOverdue,
  strikeStarted,
  type JobSituation,
  type StageInput,
} from "@/lib/jobs/stages";
import { isLockingStatus } from "@/lib/jobs/status";

export const CREW_STAGES = ["details", "load", "returns"] as const;
export type CrewStage = (typeof CREW_STAGES)[number];

export const CREW_STAGE_LABELS: Record<CrewStage, string> = {
  details: "Details",
  load: "Loading",
  returns: "Returns",
};

/** Trucks are often loaded the evening before. */
const LOADING_NEAR_MS = 24 * 60 * 60 * 1000;

export function parseCrewStage(raw: string | undefined): CrewStage | null {
  return CREW_STAGES.find((stage) => stage === raw) ?? null;
}

/** Which tab a crew member's job opens on. Only people who count open on a count. */
export function currentCrewStage(job: StageInput, canCount: boolean): CrewStage {
  if (!canCount) return "details";
  const { out, toLoad } = countPieces(job.lines);
  if (strikeStarted(job)) return out > 0 ? "returns" : "details";
  const near =
    job.loadInStart !== null &&
    job.loadInStart.getTime() - job.now.getTime() < LOADING_NEAR_MS;
  return isLockingStatus(job.status) && toLoad > 0 && near ? "load" : "details";
}

/** One line under the job name: what is left to load or bring back. */
export function crewSituation(job: StageInput): JobSituation | null {
  const { loaded, toLoad, out } = countPieces(job.lines);
  if (strikeStarted(job)) {
    if (out > 0) {
      const late = returnsOverdue(job);
      return {
        text: `${pieces(out)} ${late ? "still out" : "to check in"}`,
        problem: late,
      };
    }
    return loaded > 0
      ? { text: "Everything is checked in", problem: false }
      : null;
  }
  if (!isLockingStatus(job.status)) return null;
  if (toLoad > 0) return { text: `${pieces(toLoad)} to load`, problem: false };
  return loaded > 0 ? { text: "Everything is loaded", problem: false } : null;
}
