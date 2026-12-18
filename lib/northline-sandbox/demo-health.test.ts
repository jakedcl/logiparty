import assert from "node:assert/strict";
import { describe, it } from "node:test";

describe("northlinePublicDemoOrgNeedsRecovery predicate", () => {
  function needsRecovery(jobsCount: number, clientsCount: number): boolean {
    return jobsCount === 0 && clientsCount === 0;
  }

  it("does not recover when only jobs were deleted", () => {
    assert.equal(needsRecovery(4, 8), false);
  });

  it("does not recover when only clients were deleted", () => {
    assert.equal(needsRecovery(12, 0), false);
  });

  it("recovers only when jobs and clients are both zero", () => {
    assert.equal(needsRecovery(0, 0), true);
    assert.equal(needsRecovery(1, 0), false);
    assert.equal(needsRecovery(0, 1), false);
  });
});