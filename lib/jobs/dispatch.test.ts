import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildDispatchEvents,
  dispatchDayKeys,
  dateKeyRange,
  dispatchQueryWindow,
  dispatchDefaultCrewPhase,
  dispatchRunLabel,
  formatDispatchCrewLabel,
  formatDispatchCrewTitle,
  formatDispatchVenue,
  pickVenueLocation,
} from "./dispatch";
import { addDaysToDateKey, dateKeyIn, wallClockToDate } from "@/lib/time/zone";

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

describe("dispatchQueryWindow", () => {
  it("places a late-evening load-in on the intended NY day", () => {
    const loadIn = wallClockToDate({
      year: 2026,
      month: 12,
      day: 10,
      hour: 20,
      minute: 0,
    }, NY);
    assert.equal(dateKeyIn(loadIn, NY), "2026-12-10");

    const anchor = wallClockToDate({
      year: 2026,
      month: 12,
      day: 10,
      hour: 9,
      minute: 0,
    }, NY);
    const { rangeStart, rangeEndExclusive } = dispatchQueryWindow(anchor, NY);
    assert.ok(loadIn >= rangeStart);
    assert.ok(loadIn < rangeEndExclusive);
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

  it("formats crew as assigned count with a job-level tooltip", () => {
    assert.equal(formatDispatchCrewLabel(0), null);
    assert.equal(formatDispatchCrewLabel(1), "1 assigned");
    assert.equal(formatDispatchCrewLabel(3), "3 assigned");
    assert.equal(formatDispatchCrewTitle(0), "No crew assigned to this job");
    assert.equal(formatDispatchCrewTitle(3), "3 people assigned to this job");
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
      { todayKey: "2026-12-10", tomorrowKey: "2026-12-11" },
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
});

describe("dispatch days outside New York", () => {
  const LA = "America/Los_Angeles";

  it("uses the workspace's own today and midnight", () => {
    // 1 AM Dec 11 in New York, 10 PM Dec 10 in Los Angeles.
    const now = new Date("2026-12-11T06:00:00.000Z");
    assert.equal(dispatchQueryWindow(now, NY).todayKey, "2026-12-11");
    const la = dispatchQueryWindow(now, LA);
    assert.equal(la.todayKey, "2026-12-10");
    assert.equal(la.rangeStart.toISOString(), "2026-12-10T08:00:00.000Z");
    assert.equal(la.rangeEndExclusive.toISOString(), "2026-12-12T08:00:00.000Z");
  });

  it("covers whole days, both ends included, across a clock change", () => {
    const { start, end } = dateKeyRange("2026-03-07", "2026-03-08", LA);
    assert.equal(start.toISOString(), "2026-03-07T08:00:00.000Z");
    assert.equal(end.toISOString(), "2026-03-09T06:59:59.999Z");
  });
});
