import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { JOB_STATUSES } from "@/lib/db/schema";
import { startsHoldingLocks } from "./activation";
import {
  assertJobNotCancelled,
  assertStatusEditAllowed,
  editableJobStatuses,
  groupJobsForList,
  isLockingStatus,
  JOB_STATUS_ORDER,
  LOCKING_JOB_STATUSES,
  OFF_SCHEDULE_JOB_STATUSES,
} from "./status";
import { jobStatusLabel, sortJobStatusCounts } from "./status-display";

describe("job status rules", () => {
  it("orders every status in the enum", () => {
    assert.deepEqual([...JOB_STATUS_ORDER].sort(), [...JOB_STATUSES].sort());
  });

  it("holds locks only for upcoming and ready", () => {
    assert.deepEqual(LOCKING_JOB_STATUSES, ["upcoming", "ready"]);
    assert.equal(isLockingStatus("cancelled"), false);
    assert.equal(startsHoldingLocks("upcoming", "cancelled"), false);
  });

  it("keeps denied and cancelled jobs off the schedule, in separate lists", () => {
    assert.deepEqual(OFF_SCHEDULE_JOB_STATUSES, ["denied", "cancelled"]);
    const groups = groupJobsForList(JOB_STATUSES.map((status) => ({ status })));
    assert.deepEqual(groups.denied, [{ status: "denied" }]);
    assert.deepEqual(groups.cancelled, [{ status: "cancelled" }]);
    assert.equal(groups.active.length, 4);
  });

  it("only cancels through the cancel action, and never reopens", () => {
    assert.equal(editableJobStatuses("ready").includes("cancelled"), false);
    assert.deepEqual(editableJobStatuses("cancelled"), ["cancelled"]);
    assert.throws(() => assertStatusEditAllowed("upcoming", "cancelled"), /Use Cancel job/);
    for (const to of ["draft", "upcoming", "ready", "completed", "denied"] as const) {
      assert.throws(() => assertStatusEditAllowed("cancelled", to), /can’t be reopened/);
    }
    assert.doesNotThrow(() => assertStatusEditAllowed("cancelled", "cancelled"));
    assert.doesNotThrow(() => assertStatusEditAllowed("draft", "upcoming"));
  });

  it("closes a cancelled job to new work", () => {
    assert.throws(() => assertJobNotCancelled("cancelled"), /Duplicate it/);
    assert.doesNotThrow(() => assertJobNotCancelled("upcoming"));
  });

  it("labels and sorts cancelled last", () => {
    assert.equal(jobStatusLabel("cancelled"), "Cancelled");
    assert.deepEqual(
      sortJobStatusCounts([{ status: "cancelled" }, { status: "draft" }]).map((r) => r.status),
      ["draft", "cancelled"]
    );
  });
});
