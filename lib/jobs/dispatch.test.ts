import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  addNyCalendarDaysToKey,
  buildDispatchEvents,
  dispatchDayKeys,
  dispatchQueryWindow,
  pickVenueLocation,
} from "./dispatch";
import { dateKeyIn, wallClockToDate } from "@/lib/time/zone";

describe("dispatchDayKeys", () => {
  it("returns consecutive NY calendar days", () => {
    const now = wallClockToDate({
      year: 2026,
      month: 12,
      day: 10,
      hour: 20,
      minute: 0,
    });
    const { todayKey, tomorrowKey } = dispatchDayKeys(now);
    assert.equal(todayKey, "2026-12-10");
    assert.equal(tomorrowKey, "2026-12-11");
    assert.equal(addNyCalendarDaysToKey(todayKey, 1), tomorrowKey);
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
    });
    assert.equal(dateKeyIn(loadIn), "2026-12-10");

    const anchor = wallClockToDate({
      year: 2026,
      month: 12,
      day: 10,
      hour: 9,
      minute: 0,
    });
    const { rangeStart, rangeEndExclusive } = dispatchQueryWindow(anchor);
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

describe("buildDispatchEvents", () => {
  it("emits load-in and load-out on separate NY days", () => {
    const loadIn = wallClockToDate({
      year: 2026,
      month: 12,
      day: 10,
      hour: 8,
      minute: 0,
    });
    const loadOut = wallClockToDate({
      year: 2026,
      month: 12,
      day: 11,
      hour: 18,
      minute: 0,
    });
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
      }
    );
    assert.equal(events.length, 2);
    assert.equal(events[0].kind, "load_in");
    assert.equal(events[0].dayKey, "2026-12-10");
    assert.equal(events[1].kind, "load_out");
    assert.equal(events[1].dayKey, "2026-12-11");
    assert.deepEqual(events[0].trucks, ["Van 1"]);
    assert.equal(events[0].crewCount, 3);
  });
});