import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildDispatchProblems,
  dispatchLoadWindow,
  dispatchHeadline,
  dispatchRunKey,
  groupProblemsByRun,
  isDispatchAlertStatus,
  loadWindowsOverlap,
  type DispatchAlertEvent,
  type FleetOverlapAssignment,
} from "./dispatch-alerts";

function event(
  partial: Partial<DispatchAlertEvent> &
    Pick<DispatchAlertEvent, "jobId" | "jobName">
): DispatchAlertEvent {
  return {
    jobStatus: "upcoming",
    kind: "load_in",
    at: new Date("2026-12-29T13:00:00.000Z"),
    trucks: ["Box Truck 12"],
    crewCount: 2,
    ...partial,
  };
}

function assignment(
  partial: Partial<FleetOverlapAssignment> &
    Pick<FleetOverlapAssignment, "jobId" | "jobName">
): FleetOverlapAssignment {
  return {
    jobStatus: "ready",
    vehicleId: "veh-1",
    vehicleName: "Flatbed 9",
    jobStart: new Date("2026-12-29T12:00:00.000Z"),
    jobEnd: new Date("2026-12-30T02:00:00.000Z"),
    loadInStart: new Date("2026-12-29T12:00:00.000Z"),
    loadOutEnd: new Date("2026-12-30T02:00:00.000Z"),
    ...partial,
  };
}

describe("isDispatchAlertStatus", () => {
  it("alerts on upcoming and ready jobs only", () => {
    assert.equal(isDispatchAlertStatus("upcoming"), true);
    assert.equal(isDispatchAlertStatus("ready"), true);
    assert.equal(isDispatchAlertStatus("draft"), false);
    assert.equal(isDispatchAlertStatus("denied"), false);
    assert.equal(isDispatchAlertStatus("completed"), false);
  });
});

describe("dispatchLoadWindow", () => {
  it("uses load-in start and load-out end when present", () => {
    const window = dispatchLoadWindow({
      jobStart: new Date("2026-12-29T14:00:00.000Z"),
      jobEnd: new Date("2026-12-30T22:00:00.000Z"),
      loadInStart: new Date("2026-12-29T13:00:00.000Z"),
      loadOutEnd: new Date("2026-12-30T23:00:00.000Z"),
    });
    assert.equal(window?.start.toISOString(), "2026-12-29T13:00:00.000Z");
    assert.equal(window?.end.toISOString(), "2026-12-30T23:00:00.000Z");
  });
});

describe("loadWindowsOverlap", () => {
  it("detects overlapping windows and ignores touching endpoints", () => {
    const morning = {
      start: new Date("2026-12-29T12:00:00.000Z"),
      end: new Date("2026-12-29T16:00:00.000Z"),
    };
    const midday = {
      start: new Date("2026-12-29T15:00:00.000Z"),
      end: new Date("2026-12-29T18:00:00.000Z"),
    };
    const afternoon = {
      start: new Date("2026-12-29T16:00:00.000Z"),
      end: new Date("2026-12-29T20:00:00.000Z"),
    };
    assert.equal(loadWindowsOverlap(morning, midday), true);
    assert.equal(loadWindowsOverlap(morning, afternoon), false);
  });
});

describe("buildDispatchProblems", () => {
  it("returns nothing when every run has a truck and crew", () => {
    const problems = buildDispatchProblems({
      events: [
        event({ jobId: "job-1", jobName: "Red Bull Brooklyn Mirage" }),
      ],
    });
    assert.deepEqual(problems, []);
  });

  it("flags a run with no truck and a run with no crew", () => {
    const problems = buildDispatchProblems({
      events: [
        event({
          jobId: "job-monster",
          jobName: "Monster Times Square Takeover",
          trucks: [],
          crewCount: 3,
        }),
        event({
          jobId: "job-gotham",
          jobName: "Gotham Glow Fashion Week",
          trucks: ["Sprinter 7"],
          crewCount: 0,
          kind: "load_out",
        }),
      ],
    });
    assert.equal(problems.length, 2);
    assert.equal(problems[0].kind, "missing_truck");
    assert.equal(problems[0].message, "No truck");
    assert.equal(problems[0].runKind, "load_in");
    assert.equal(problems[1].kind, "missing_crew");
    assert.equal(problems[1].message, "No crew");
    assert.equal(problems[1].runKind, "load_out");
  });

  it("counts a job once when load-in and load-out are both on the board", () => {
    const problems = buildDispatchProblems({
      events: [
        event({
          jobId: "job-1",
          jobName: "Red Bull Brooklyn Mirage",
          kind: "load_in",
          at: new Date("2026-12-29T13:00:00.000Z"),
          trucks: [],
        }),
        event({
          jobId: "job-1",
          jobName: "Red Bull Brooklyn Mirage",
          kind: "load_out",
          at: new Date("2026-12-30T23:00:00.000Z"),
          trucks: [],
        }),
      ],
    });
    assert.equal(problems.length, 1);
    assert.equal(problems[0].runKind, "load_in");
  });

  it("skips draft, denied, and completed jobs", () => {
    const problems = buildDispatchProblems({
      events: [
        event({
          jobId: "draft-1",
          jobName: "Holiday Window",
          jobStatus: "draft",
          trucks: [],
          crewCount: 0,
        }),
        event({
          jobId: "done-1",
          jobName: "Pier 17 Wrap",
          jobStatus: "completed",
          trucks: [],
          crewCount: 0,
        }),
      ],
    });
    assert.deepEqual(problems, []);
  });

  it("flags the same truck on overlapping load windows", () => {
    const problems = buildDispatchProblems({
      events: [
        event({
          jobId: "job-a",
          jobName: "Red Bull Brooklyn Mirage",
        }),
        event({
          jobId: "job-b",
          jobName: "Gotham Glow Fashion Week",
          at: new Date("2026-12-29T15:30:00.000Z"),
        }),
      ],
      overlapAssignments: [
        assignment({ jobId: "job-a", jobName: "Red Bull Brooklyn Mirage" }),
        assignment({
          jobId: "job-b",
          jobName: "Gotham Glow Fashion Week",
          loadInStart: new Date("2026-12-29T18:00:00.000Z"),
          loadOutEnd: new Date("2026-12-30T04:00:00.000Z"),
        }),
      ],
    });
    assert.equal(problems.length, 1);
    assert.equal(problems[0].kind, "truck_overlap");
    assert.equal(problems[0].jobId, "job-a");
    assert.equal(
      problems[0].message,
      "Flatbed 9 is also on Gotham Glow Fashion Week"
    );
  });

  it("does not flag the same truck when load windows only touch", () => {
    const problems = buildDispatchProblems({
      events: [event({ jobId: "job-a", jobName: "Morning run" })],
      overlapAssignments: [
        assignment({
          jobId: "job-a",
          jobName: "Morning run",
          loadInStart: new Date("2026-12-29T12:00:00.000Z"),
          loadOutEnd: new Date("2026-12-29T16:00:00.000Z"),
        }),
        assignment({
          jobId: "job-b",
          jobName: "Afternoon run",
          loadInStart: new Date("2026-12-29T16:00:00.000Z"),
          loadOutEnd: new Date("2026-12-29T20:00:00.000Z"),
        }),
      ],
    });
    assert.deepEqual(problems, []);
  });

  it("ignores overlap when neither job has a run on the board", () => {
    const problems = buildDispatchProblems({
      events: [event({ jobId: "job-today", jobName: "Today run" })],
      overlapAssignments: [
        assignment({ jobId: "job-later-a", jobName: "Later A" }),
        assignment({ jobId: "job-later-b", jobName: "Later B" }),
      ],
    });
    assert.deepEqual(problems, []);
  });
});

describe("groupProblemsByRun", () => {
  it("puts both problems on the job's first run only", () => {
    const loadIn = event({ jobId: "job-1", jobName: "A", trucks: [], crewCount: 0 });
    const loadOut = event({
      ...loadIn,
      kind: "load_out",
      at: new Date("2026-12-30T23:00:00.000Z"),
    });
    const byRun = groupProblemsByRun(
      buildDispatchProblems({ events: [loadOut, loadIn] })
    );
    assert.deepEqual(
      byRun.get(dispatchRunKey(loadIn))?.map((p) => p.message),
      ["No truck", "No crew"]
    );
    assert.equal(byRun.get(dispatchRunKey(loadOut)), undefined);
  });
});

describe("dispatchHeadline", () => {
  it("says how many runs and how many need fixing", () => {
    assert.equal(dispatchHeadline(3, 1, "today"), "3 runs today, 1 to fix");
    assert.equal(dispatchHeadline(1, 0, "tomorrow"), "1 run tomorrow");
    assert.equal(dispatchHeadline(0, 0, "Sunday"), "No runs Sunday");
  });
});
