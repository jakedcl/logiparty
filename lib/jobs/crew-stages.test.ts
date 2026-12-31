import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { crewSituation, currentCrewStage } from "./crew-stages";
import type { StageInput, StageLine } from "./stages";

const at = (iso: string) => new Date(iso);
const line = (assigned: number, loaded: number, returned = 0): StageLine => ({
  quantityAssigned: assigned,
  quantityLoaded: loaded,
  quantityReturned: returned,
  quantityMissing: 0,
  quantityDamaged: 0,
  returnCheckedInAt: null,
});
function input(over: Partial<StageInput>): StageInput {
  return {
    status: "ready",
    loadInStart: at("2026-11-09T13:00:00Z"),
    loadOutStart: at("2026-11-12T01:00:00Z"),
    loadOutEnd: at("2026-11-12T04:00:00Z"),
    lines: [line(5, 0)],
    vehicleCount: 1,
    crewPhases: ["LoadIn"],
    now: at("2026-11-09T12:00:00Z"),
    ...over,
  };
}

describe("currentCrewStage", () => {
  it("opens on loading from the day before until everything is on", () => {
    assert.equal(currentCrewStage(input({}), true), "load");
    assert.equal(currentCrewStage(input({ now: at("2026-11-07T12:00:00Z") }), true), "details");
    assert.equal(currentCrewStage(input({ lines: [line(5, 5)] }), true), "details");
  });
  it("opens on returns once load-out begins with items out", () => {
    const now = at("2026-11-12T02:00:00Z");
    assert.equal(currentCrewStage(input({ now, lines: [line(5, 5)] }), true), "returns");
    assert.equal(currentCrewStage(input({ now, lines: [line(5, 5, 5)] }), true), "details");
  });
  it("opens on details for people who do not count items", () => {
    assert.equal(currentCrewStage(input({}), false), "details");
  });
});

describe("crewSituation", () => {
  it("is only a problem once items are late", () => {
    const lines = [line(5, 5, 2)];
    assert.deepEqual(crewSituation(input({ lines, now: at("2026-11-12T02:00:00Z") })), {
      text: "3 pieces to check in",
      problem: false,
    });
    assert.deepEqual(crewSituation(input({ lines, now: at("2026-11-12T05:00:00Z") })), {
      text: "3 pieces still out",
      problem: true,
    });
  });
  it("says what is left to load, and nothing on a cancelled job with nothing out", () => {
    assert.equal(crewSituation(input({}))?.text, "5 pieces to load");
    assert.equal(crewSituation(input({ lines: [line(5, 5)] }))?.text, "Everything is loaded");
    assert.equal(crewSituation(input({ status: "cancelled" })), null);
    assert.equal(crewSituation(input({ lines: [] })), null);
  });
});
