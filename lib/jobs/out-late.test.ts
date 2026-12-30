import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  classifyOutLateLine,
  partitionOutLateRows,
  quantityStillOut,
  type RawOutLateCandidate,
} from "./out-late";

const baseJob = {
  status: "ready",
  loadInStart: new Date("2026-06-01T12:00:00-04:00"),
  loadOutEnd: new Date("2026-06-03T18:00:00-04:00"),
};

const baseLine = {
  quantityLoaded: 10,
  quantityReturned: 0,
  quantityMissing: 0,
  quantityDamaged: 0,
  returnCheckedInAt: null as Date | null,
};

describe("cancelled jobs", () => {
  const cancelled = { ...baseJob, status: "cancelled" };
  const beforeLoadIn = new Date("2026-05-30T12:00:00-04:00");

  it("never hides units that are still out, even before load-in", () => {
    assert.equal(classifyOutLateLine(baseLine, cancelled, beforeLoadIn).bucket, "out_now");
  });

  it("drops lines that are fully checked in", () => {
    const line = { ...baseLine, quantityReturned: 10, returnCheckedInAt: beforeLoadIn };
    assert.equal(classifyOutLateLine(line, cancelled, beforeLoadIn).bucket, null);
  });
});

describe("quantityStillOut", () => {
  it("subtracts returned, missing, and damaged from loaded", () => {
    assert.equal(
      quantityStillOut({
        quantityLoaded: 10,
        quantityReturned: 4,
        quantityMissing: 2,
        quantityDamaged: 1,
        returnCheckedInAt: null,
      }),
      3
    );
  });
});

describe("classifyOutLateLine", () => {
  it("lists active loaded lines as out now after load-in", () => {
    const now = new Date("2026-06-02T12:00:00-04:00");
    const result = classifyOutLateLine(baseLine, baseJob, now);
    assert.equal(result.bucket, "out_now");
  });

  it("does not list out now before load-in", () => {
    const now = new Date("2026-05-31T12:00:00-04:00");
    const result = classifyOutLateLine(baseLine, baseJob, now);
    assert.equal(result.bucket, null);
  });

  it("prefers returning late after load-out with open quantity", () => {
    const now = new Date("2026-06-04T08:00:00-04:00");
    const result = classifyOutLateLine(baseLine, baseJob, now);
    assert.equal(result.bucket, "returning_late");
    if (result.bucket === "returning_late") {
      assert.ok(result.reasons.includes("past_load_out_incomplete"));
      assert.ok(result.reasons.includes("overdue_no_checkin"));
    }
  });

  it("flags reported missing even when fully accounted", () => {
    const now = new Date("2026-06-02T12:00:00-04:00");
    const result = classifyOutLateLine(
      {
        ...baseLine,
        quantityReturned: 8,
        quantityMissing: 2,
        returnCheckedInAt: now,
      },
      baseJob,
      now
    );
    assert.equal(result.bucket, "returning_late");
    if (result.bucket === "returning_late") {
      assert.deepEqual(result.reasons, ["reported_missing"]);
    }
  });

  it("omits completed jobs with full return", () => {
    const now = new Date("2026-06-04T08:00:00-04:00");
    const result = classifyOutLateLine(
      {
        quantityLoaded: 10,
        quantityReturned: 10,
        quantityMissing: 0,
        quantityDamaged: 0,
        returnCheckedInAt: now,
      },
      { ...baseJob, status: "completed" },
      now
    );
    assert.equal(result.bucket, null);
  });
});

describe("partitionOutLateRows", () => {
  it("splits candidates into two tables without overlap", () => {
    const now = new Date("2026-06-02T12:00:00-04:00");
    const candidates: RawOutLateCandidate[] = [
      {
        lineId: "a",
        jobId: "j1",
        jobName: "Alpha",
        jobStatus: "ready",
        clientName: "Client A",
        itemType: "client",
        itemSku: "SKU-1",
        itemName: "Case",
        loadInStart: baseJob.loadInStart,
        loadOutEnd: baseJob.loadOutEnd,
        ...baseLine,
      },
      {
        lineId: "b",
        jobId: "j2",
        jobName: "Bravo",
        jobStatus: "ready",
        clientName: "Client B",
        itemType: "org",
        itemSku: "EQ-1",
        itemName: "Cart",
        loadInStart: baseJob.loadInStart,
        loadOutEnd: new Date("2026-06-01T08:00:00-04:00"),
        ...baseLine,
      },
    ];
    const { outNow, returningLate } = partitionOutLateRows(candidates, now);
    assert.equal(outNow.length, 1);
    assert.equal(outNow[0]!.lineId, "a");
    assert.equal(returningLate.length, 1);
    assert.equal(returningLate[0]!.lineId, "b");
  });
});