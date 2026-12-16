import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assignmentPhaseLabel } from "@/lib/format/assignment";

describe("assignmentPhaseLabel", () => {
  it("humanizes load phases", () => {
    assert.equal(assignmentPhaseLabel("LoadIn"), "Load-in");
    assert.equal(assignmentPhaseLabel("LoadOut"), "Load-out");
  });

  it("passes through unknown values", () => {
    assert.equal(assignmentPhaseLabel("Setup"), "Setup");
  });
});