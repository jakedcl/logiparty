import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  assignmentPhaseLabel,
  formatActivityActionForDisplay,
} from "@/lib/format/assignment";

describe("assignmentPhaseLabel", () => {
  it("humanizes load phases", () => {
    assert.equal(assignmentPhaseLabel("LoadIn"), "Load-in");
    assert.equal(assignmentPhaseLabel("LoadOut"), "Load-out");
  });

  it("passes through unknown values", () => {
    assert.equal(assignmentPhaseLabel("Setup"), "Setup");
  });
});

describe("formatActivityActionForDisplay", () => {
  it("humanizes crew assignment actions", () => {
    assert.equal(
      formatActivityActionForDisplay("Assigned crew (LoadIn / Lead)"),
      "Assigned crew (Load-in / Lead)"
    );
    assert.equal(
      formatActivityActionForDisplay("Assigned crew (LoadOut / Driver)"),
      "Assigned crew (Load-out / Driver)"
    );
  });
});