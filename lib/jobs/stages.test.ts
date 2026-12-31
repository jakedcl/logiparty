import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  currentJobStage,
  jobSituation,
  missingAssignments,
  parseJobStage,
  type StageInput,
  type StageLine,
} from "./stages";

const now = new Date("2026-06-10T12:00:00Z");
const day = (n: number) => new Date(now.getTime() + n * 86_400_000);

function line(part: Partial<StageLine> = {}): StageLine {
  return {
    quantityAssigned: 8,
    quantityLoaded: 0,
    quantityReturned: 0,
    quantityMissing: 0,
    quantityDamaged: 0,
    returnCheckedInAt: null,
    ...part,
  };
}

function job(part: Partial<StageInput> = {}): StageInput {
  return {
    status: "upcoming",
    loadInStart: day(20),
    loadOutStart: day(22),
    loadOutEnd: day(23),
    lines: [],
    vehicleCount: 1,
    crewPhases: ["LoadIn", "LoadOut"],
    now,
    ...part,
  };
}

const striking = { loadInStart: day(-3), loadOutStart: day(-1), loadOutEnd: day(1) };
const overdue = { loadInStart: day(-5), loadOutStart: day(-3), loadOutEnd: day(-2) };

describe("currentJobStage", () => {
  it("follows the job from planning to billing", () => {
    const loaded = [line({ quantityLoaded: 6 })];
    const back = [line({ quantityLoaded: 6, quantityReturned: 6 })];
    assert.equal(currentJobStage(job({ status: "draft" })), "plan");
    assert.equal(currentJobStage(job({ lines: [line()] })), "plan");
    assert.equal(currentJobStage(job({ lines: loaded })), "truck");
    assert.equal(currentJobStage(job({ ...striking, lines: loaded })), "strike");
    assert.equal(currentJobStage(job({ ...striking, lines: back })), "strike");
    assert.equal(currentJobStage(job({ status: "completed", lines: loaded })), "strike");
    assert.equal(currentJobStage(job({ status: "completed", lines: back })), "billing");
  });

  it("opens a cancelled job on returns only while goods are out", () => {
    assert.equal(currentJobStage(job({ status: "cancelled" })), "plan");
    assert.equal(
      currentJobStage(job({ status: "cancelled", lines: [line({ quantityLoaded: 1 })] })),
      "strike"
    );
  });
});

describe("parseJobStage", () => {
  it("ignores unknown stages", () => {
    assert.equal(parseJobStage("truck"), "truck");
    assert.equal(parseJobStage("nope"), null);
    assert.equal(parseJobStage(undefined), null);
  });
});

describe("missingAssignments", () => {
  it("is urgent only when load-in is within a week", () => {
    const bare = { vehicleCount: 0, crewPhases: ["LoadIn"] };
    assert.deepEqual(missingAssignments(job(bare)), {
      items: ["a truck", "load-out crew"],
      urgent: false,
    });
    assert.equal(missingAssignments(job({ ...bare, loadInStart: day(3) })).urgent, true);
    assert.equal(missingAssignments(job({ ...bare, ...overdue })).urgent, false);
    assert.deepEqual(missingAssignments(job({ ...bare, status: "draft" })).items, []);
  });
});

describe("jobSituation", () => {
  const text = (part: Partial<StageInput>) => jobSituation(job(part));

  it("lists what is left before load-in", () => {
    assert.deepEqual(
      text({ vehicleCount: 0, crewPhases: [], lines: [line({ quantityLoaded: 2 })] }),
      {
        text: "Still needs a truck, load-in crew, load-out crew and 6 pieces loaded",
        problem: false,
      }
    );
    assert.deepEqual(text({ lines: [line({ quantityLoaded: 8 })] }), {
      text: "Everything is set",
      problem: false,
    });
  });

  it("counts pieces out while the job is running", () => {
    assert.equal(
      text({ loadInStart: day(-1), lines: [line({ quantityLoaded: 8 })] })?.text,
      "8 pieces out on the job"
    );
  });

  it("turns red only once returns are late", () => {
    const lines = [line({ quantityLoaded: 6, quantityReturned: 5 })];
    assert.deepEqual(text({ ...striking, lines }), {
      text: "1 piece to check in",
      problem: false,
    });
    assert.deepEqual(text({ ...overdue, lines }), {
      text: "1 piece still out",
      problem: true,
    });
  });

  it("names losses after check-in", () => {
    const lost = line({
      quantityLoaded: 6,
      quantityReturned: 3,
      quantityMissing: 2,
      quantityDamaged: 1,
    });
    assert.deepEqual(text({ status: "completed", lines: [lost] }), {
      text: "Checked in, 2 missing and 1 damaged",
      problem: true,
    });
    assert.equal(
      text({ status: "completed", lines: [line({ quantityLoaded: 2, quantityReturned: 2 })] })?.text,
      "Everything is back"
    );
  });

  it("says nothing when there is nothing to say", () => {
    assert.equal(text({ status: "draft" }), null);
    assert.equal(text({ status: "completed" }), null);
  });
});
