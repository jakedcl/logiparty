import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  dispatchWeekDayKeys,
  dispatchWeekQueryWindow,
  jobsCalendarDayHref,
} from "./dispatch-week";
import { wallClockToDate } from "@/lib/time/zone";

const NY = "America/New_York";

describe("dispatchWeekDayKeys", () => {
  it("returns seven consecutive NY days starting today", () => {
    const now = wallClockToDate({
      year: 2026,
      month: 12,
      day: 29,
      hour: 20,
      minute: 0,
    }, NY);
    assert.deepEqual(dispatchWeekDayKeys(now, NY), [
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
      "2027-01-04",
    ]);
  });

  it("stays on the NY day late in the evening", () => {
    const at = new Date("2026-12-30T03:00:00Z"); // 10 PM Dec 29 Eastern
    assert.equal(dispatchWeekDayKeys(at, NY)[0], "2026-12-29");
  });
});

describe("dispatchWeekQueryWindow", () => {
  it("covers seven NY days and excludes the eighth morning", () => {
    const now = wallClockToDate({
      year: 2026,
      month: 12,
      day: 29,
      hour: 9,
      minute: 0,
    }, NY);
    const { rangeStart, rangeEndExclusive, dayKeys } =
      dispatchWeekQueryWindow(now, NY);
    const lastEvening = wallClockToDate({
      year: 2027,
      month: 1,
      day: 4,
      hour: 20,
      minute: 0,
    }, NY);
    const nextMorning = wallClockToDate({
      year: 2027,
      month: 1,
      day: 5,
      hour: 8,
      minute: 0,
    }, NY);
    assert.equal(dayKeys.length, 7);
    assert.ok(lastEvening >= rangeStart);
    assert.ok(lastEvening < rangeEndExclusive);
    assert.ok(nextMorning >= rangeEndExclusive);
  });
});

describe("dispatch week outside New York", () => {
  it("uses the workspace's own today and midnight", () => {
    // 1 AM Dec 11 in New York, 10 PM Dec 10 in Los Angeles.
    const now = new Date("2026-12-11T06:00:00.000Z");
    assert.equal(dispatchWeekQueryWindow(now, NY).todayKey, "2026-12-11");
    const la = dispatchWeekQueryWindow(now, "America/Los_Angeles");
    assert.equal(la.todayKey, "2026-12-10");
    assert.equal(la.rangeStart.toISOString(), "2026-12-10T08:00:00.000Z");
    assert.equal(la.rangeEndExclusive.toISOString(), "2026-12-17T08:00:00.000Z");
  });
});

describe("jobsCalendarDayHref", () => {
  it("opens the Jobs calendar on that month and day", () => {
    assert.equal(
      jobsCalendarDayHref("2027-01-02"),
      "/dashboard/jobs?view=calendar&month=2027-01&date=2027-01-02"
    );
  });
});
