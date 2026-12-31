import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildDispatchEvents,
  dispatchDayKeys,
  dateKeyRange,
  dispatchDefaultCrewPhase,
  dispatchRunLabel,
  formatDispatchVenue,
  pickVenueLocation,
} from "./dispatch";
import { addDaysToDateKey, wallClockToDate } from "@/lib/time/zone";

const NY = "America/New_York";

describe("dispatchDayKeys", () => {
  it("returns consecutive NY calendar days", () => {
    const now = wallClockToDate({
      year: 2026,
      month: 12,
      day: 10,
      hour: 20,
      minute: 0,
    }, NY);
    const { todayKey, tomorrowKey } = dispatchDayKeys(now, NY);
    assert.equal(todayKey, "2026-12-10");
    assert.equal(tomorrowKey, "2026-12-11");
    assert.equal(addDaysToDateKey(todayKey, 1), tomorrowKey);
  });
});

describe("pickVenueLocation", () => {
  it("prefers venue over warehouse", () => {
    const pick = pickVenueLocation([
      { label: "Warehouse", address: "10 Storage Ln", sortOrder: 0 },
      { label: "Venue", address: "1 Broadway", sortOrder: 1 },
    ]);
    assert.deepEqual(pick, { label: "Venue", address: "1 Broadway" });
  });
});

describe("dispatch display helpers", () => {
  it("labels load-in and load-out runs", () => {
    assert.equal(dispatchRunLabel("load_in"), "Load-in");
    assert.equal(dispatchRunLabel("load_out"), "Load-out");
  });

  it("defaults crew phase to the dispatch run", () => {
    assert.equal(dispatchDefaultCrewPhase("load_in"), "LoadIn");
    assert.equal(dispatchDefaultCrewPhase("load_out"), "LoadOut");
  });

  it("collapses a generic Venue label to the address", () => {
    assert.equal(
      formatDispatchVenue("Venue", "1 Broadway"),
      "1 Broadway"
    );
    assert.equal(
      formatDispatchVenue("Load-in", "200 Pier 17, New York, NY"),
      "Load-in · 200 Pier 17, New York, NY"
    );
    assert.equal(formatDispatchVenue(null, null), null);
  });
});

describe("buildDispatchEvents", () => {
  it("emits load-in and load-out on separate NY days", () => {
    const loadIn = wallClockToDate({
      year: 2026,
      month: 12,
      day: 10,
      hour: 8,
      minute: 0,
    }, NY);
    const loadOut = wallClockToDate({
      year: 2026,
      month: 12,
      day: 11,
      hour: 18,
      minute: 0,
    }, NY);
    const events = buildDispatchEvents(
      [
        {
          id: "job-1",
          name: "Demo",
          status: "ready",
          clientName: "Acme",
          loadInStart: loadIn,
          loadOutStart: loadOut,
        },
      ],
      ["2026-12-10", "2026-12-11"],
      {
        locationsByJobId: new Map(),
        trucksByJobId: new Map([["job-1", ["Van 1"]]]),
        crewCountByJobId: new Map([["job-1", 3]]),
      }, NY);
    assert.equal(events.length, 2);
    assert.equal(events[0].kind, "load_in");
    assert.equal(events[0].dayKey, "2026-12-10");
    assert.equal(events[1].kind, "load_out");
    assert.equal(events[1].dayKey, "2026-12-11");
    assert.deepEqual(events[0].trucks, ["Van 1"]);
    assert.equal(events[0].crewCount, 3);
  });

  it("keeps an 8 PM Eastern run on its NY day and drops runs off the board", () => {
    const evening = new Date("2026-12-11T01:00:00.000Z"); // 8 PM Dec 10 Eastern
    const later = new Date("2026-12-20T15:00:00.000Z");
    const events = buildDispatchEvents(
      [
        {
          id: "job-1",
          name: "Demo",
          status: "ready",
          clientName: "Acme",
          loadInStart: evening,
          loadOutStart: later,
        },
      ],
      ["2026-12-10", "2026-12-11"],
      {
        locationsByJobId: new Map(),
        trucksByJobId: new Map(),
        crewCountByJobId: new Map(),
      }, NY);
    assert.deepEqual(
      events.map((e) => [e.kind, e.dayKey]),
      [["load_in", "2026-12-10"]]
    );
  });
});

describe("dateKeyRange outside New York", () => {
  const LA = "America/Los_Angeles";

  it("covers whole days, both ends included, across a clock change", () => {
    const { start, end } = dateKeyRange("2026-03-07", "2026-03-08", LA);
    assert.equal(start.toISOString(), "2026-03-07T08:00:00.000Z");
    assert.equal(end.toISOString(), "2026-03-09T06:59:59.999Z");
  });
});
