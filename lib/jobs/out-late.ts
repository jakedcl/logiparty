/**
 * WH-OUT-LATE — classification for “Out now” vs “Returning late” inventory rows.
 *
 * ## Shared quantities
 * - `accounted` = returned + missing + damaged (each ≤ loaded; partial check-ins allowed).
 * - `quantityStillOut` = loaded − accounted (units not yet reconciled on the line).
 * - Return check-in is **complete** when `quantityStillOut === 0` and `quantityLoaded > 0`.
 *
 * ## Out now
 * A line appears in **Out now** when ALL hold:
 * 1. `quantityStillOut > 0` (material is still unreconciled / physically out).
 * 2. Job status is `upcoming` or `ready`.
 * 3. Load-in has started: `load_in_start` is null OR `now >= load_in_start`.
 *    A `cancelled` job skips 2 and 3: cancelling is refused while units are out, so units that
 *    turn up as still out later (a corrected check-in) must not disappear.
 * 4. The line is not classified as **Returning late** (late rules take precedence).
 *
 * ## Returning late
 * A line appears in **Returning late** when ANY hold:
 * 1. **Past load-out window:** `load_out_end` is set, `now > load_out_end`, and return check-in is
 *    incomplete (`quantityStillOut > 0`).
 * 2. **Reported missing:** `quantity_missing > 0` (strike check-in recorded missing units).
 * 3. **Overdue check-in:** `load_out_end` is set, `now > load_out_end`, `return_checked_in_at` is
 *    null, and `quantity_loaded > 0` (nothing reconciled yet after the job was due back).
 *
 * Rows in neither bucket are omitted (e.g. draft jobs, completed with full return, or upcoming
 * before load-in with zero loaded).
 */

import { isLockingStatus } from "@/lib/jobs/status";

export type OutLateLineCounts = {
  quantityLoaded: number;
  quantityReturned: number;
  quantityMissing: number;
  quantityDamaged: number;
  returnCheckedInAt: Date | null;
};

export type OutLateJobContext = {
  status: string;
  loadInStart: Date | null;
  loadOutEnd: Date | null;
};

export type ReturningLateReason =
  | "past_load_out_incomplete"
  | "reported_missing"
  | "overdue_no_checkin";

export type OutLateBucket = "out_now" | "returning_late";

export function quantityAccounted(line: OutLateLineCounts): number {
  return line.quantityReturned + line.quantityMissing + line.quantityDamaged;
}

/** Units loaded on the job that are not yet returned, missing, or damaged. */
export function quantityStillOut(line: OutLateLineCounts): number {
  return Math.max(0, line.quantityLoaded - quantityAccounted(line));
}

export function isReturnCheckInComplete(line: OutLateLineCounts): boolean {
  return line.quantityLoaded > 0 && quantityStillOut(line) === 0;
}

export function isLoadInStarted(job: OutLateJobContext, now: Date): boolean {
  if (job.loadInStart === null) return true;
  return now.getTime() >= job.loadInStart.getTime();
}

export function isPastLoadOutEnd(job: OutLateJobContext, now: Date): boolean {
  if (job.loadOutEnd === null) return false;
  return now.getTime() > job.loadOutEnd.getTime();
}

export type OutLateClassification =
  | { bucket: null; reasons: [] }
  | { bucket: "returning_late"; reasons: ReturningLateReason[] }
  | { bucket: "out_now"; reasons: [] };

export function classifyOutLateLine(
  line: OutLateLineCounts,
  job: OutLateJobContext,
  now: Date
): OutLateClassification {
  if (line.quantityLoaded <= 0) {
    return { bucket: null, reasons: [] };
  }

  const reasons: ReturningLateReason[] = [];
  const stillOut = quantityStillOut(line);
  const checkInComplete = isReturnCheckInComplete(line);
  const pastLoadOut = isPastLoadOutEnd(job, now);

  if (line.quantityMissing > 0) {
    reasons.push("reported_missing");
  }

  if (pastLoadOut && !checkInComplete) {
    reasons.push("past_load_out_incomplete");
  }

  if (
    pastLoadOut &&
    line.returnCheckedInAt === null &&
    quantityAccounted(line) === 0 &&
    line.quantityLoaded > 0
  ) {
    reasons.push("overdue_no_checkin");
  }

  if (reasons.length > 0) {
    const unique = [...new Set(reasons)];
    return { bucket: "returning_late", reasons: unique };
  }

  if (
    stillOut > 0 &&
    (job.status === "cancelled" ||
      (isLockingStatus(job.status) && isLoadInStarted(job, now)))
  ) {
    return { bucket: "out_now", reasons: [] };
  }

  return { bucket: null, reasons: [] };
}

export type OutLateReportRow = {
  lineId: string;
  jobId: string;
  jobName: string;
  jobStatus: string;
  clientName: string;
  itemType: "client" | "org";
  itemSku: string | null;
  itemName: string;
  quantityStillOut: number;
  quantityLoaded: number;
  quantityMissing: number;
  loadOutEnd: Date | null;
  reasons: ReturningLateReason[];
};

export type RawOutLateCandidate = OutLateLineCounts & {
  lineId: string;
  jobId: string;
  jobName: string;
  jobStatus: string;
  clientName: string;
  itemType: "client" | "org";
  itemSku: string | null;
  itemName: string;
  loadInStart: Date | null;
  loadOutEnd: Date | null;
};

export function partitionOutLateRows(
  candidates: RawOutLateCandidate[],
  now: Date
): { outNow: OutLateReportRow[]; returningLate: OutLateReportRow[] } {
  const outNow: OutLateReportRow[] = [];
  const returningLate: OutLateReportRow[] = [];

  for (const row of candidates) {
    const job: OutLateJobContext = {
      status: row.jobStatus,
      loadInStart: row.loadInStart,
      loadOutEnd: row.loadOutEnd,
    };
    const line: OutLateLineCounts = {
      quantityLoaded: row.quantityLoaded,
      quantityReturned: row.quantityReturned,
      quantityMissing: row.quantityMissing,
      quantityDamaged: row.quantityDamaged,
      returnCheckedInAt: row.returnCheckedInAt,
    };
    const result = classifyOutLateLine(line, job, now);
    if (result.bucket === null) continue;

    const reportRow: OutLateReportRow = {
      lineId: row.lineId,
      jobId: row.jobId,
      jobName: row.jobName,
      jobStatus: row.jobStatus,
      clientName: row.clientName,
      itemType: row.itemType,
      itemSku: row.itemSku,
      itemName: row.itemName,
      quantityStillOut: quantityStillOut(line),
      quantityLoaded: row.quantityLoaded,
      quantityMissing: row.quantityMissing,
      loadOutEnd: row.loadOutEnd,
      reasons: result.bucket === "returning_late" ? result.reasons : [],
    };

    if (result.bucket === "returning_late") {
      returningLate.push(reportRow);
    } else {
      outNow.push(reportRow);
    }
  }

  const byJobThenSku = (a: OutLateReportRow, b: OutLateReportRow) =>
    a.jobName.localeCompare(b.jobName) ||
    (a.itemSku ?? "").localeCompare(b.itemSku ?? "") ||
    a.itemName.localeCompare(b.itemName);

  outNow.sort(byJobThenSku);
  returningLate.sort(byJobThenSku);

  return { outNow, returningLate };
}