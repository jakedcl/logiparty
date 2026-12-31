import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  countDispatchWeekDays,
  dispatchWeekDayKeys,
  dispatchWeekQueryWindow,
  jobsCalendarDayHref,
} from "./dispatch-week";
import { dateKeyIn, wallClockToDate } from "@/lib/time/zone";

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

describe("countDispatchWeekDays", () => {
  const dayKeys = [
    "2026-12-29",
    "2026-12-30",
    "2026-12-31",
    "2027-01-01",
    "2027-01-02",
    "2027-01-03",
    "2027-01-04",
  ];

  it("counts load-in and load-out on their own NY days", () => {
    const loadIn = wallClockToDate({
      year: 2026,
      month: 12,
      day: 30,
      hour: 8,
      minute: 0,
    }, NY);
    const loadOut = wallClockToDate({
      year: 2026,
      month: 12,
      day: 31,
      hour: 18,
      minute: 0,
    }, NY);
    const days = countDispatchWeekDays(
      [{ loadInStart: loadIn, loadOutStart: loadOut }],
      dayKeys, NY);
    assert.deepEqual(
      days.find((d) => d.dayKey === "2026-12-30"),
      { dayKey: "2026-12-30", loadInCount: 1, loadOutCount: 0 }
    );
    assert.deepEqual(
      days.find((d) => d.dayKey === "2026-12-31"),
      { dayKey: "2026-12-31", loadInCount: 0, loadOutCount: 1 }
    );
  });

  it("keeps an 8 PM Eastern load-in on that NY day, not the next UTC day", () => {
    const loadIn = wallClockToDate({
      year: 2026,
      month: 12,
      day: 29,
      hour: 20,
      minute: 0,
    }, NY);
    assert.equal(dateKeyIn(loadIn, NY), "2026-12-29");
    assert.equal(loadIn.toISOString().slice(0, 10), "2026-12-30");

    const days = countDispatchWeekDays(
      [{ loadInStart: loadIn, loadOutStart: null }],
      dayKeys, NY);
    assert.equal(days[0].loadInCount, 1);
    assert.equal(days[1].loadInCount, 0);
  });

  it("ignores runs outside the seven-day window", () => {
    const before = wallClockToDate({
      year: 2026,
      month: 12,
      day: 28,
      hour: 10,
      minute: 0,
    }, NY);
    const after = wallClockToDate({
      year: 2027,
      month: 1,
      day: 5,
      hour: 10,
      minute: 0,
    }, NY);
    const days = countDispatchWeekDays(
      [
        { loadInStart: before, loadOutStart: after },
        { loadInStart: null, loadOutStart: null },
      ],
      dayKeys, NY);
    assert.ok(days.every((d) => d.loadInCount === 0 && d.loadOutCount === 0));
  });

  it("adds two load-ins on the same day", () => {
    const morning = wallClockToDate({
      year: 2026,
      month: 12,
      day: 29,
      hour: 7,
      minute: 0,
    }, NY);
    const afternoon = wallClockToDate({
      year: 2026,
      month: 12,
      day: 29,
      hour: 14,
      minute: 0,
    }, NY);
    const days = countDispatchWeekDays(
      [
        { loadInStart: morning, loadOutStart: null },
        { loadInStart: afternoon, loadOutStart: null },
      ],
      dayKeys, NY);
    assert.equal(days[0].loadInCount, 2);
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
