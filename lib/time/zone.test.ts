import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  TIME_ZONE_OPTIONS,
  addDaysToDateKey,
  dateKeyIn,
  isTimeZone,
  parseDateTimeLocal,
  toDateTimeLocalValue,
  wallClockToDate,
} from "./zone";

const NY = "America/New_York";

const iso = (d: Date | null) => d?.toISOString() ?? null;

describe("parseDateTimeLocal", () => {
  it("reads a typed time as New York time, whatever the server clock is", () => {
    // 8 PM Eastern in winter (EST, UTC−5) is 01:00 UTC the next day.
    assert.equal(iso(parseDateTimeLocal("2026-12-10T20:00", NY)), "2026-12-11T01:00:00.000Z");
    // Summer (EDT, UTC−4).
    assert.equal(iso(parseDateTimeLocal("2026-07-04T20:00", NY)), "2026-07-05T00:00:00.000Z");
    assert.equal(iso(parseDateTimeLocal("2026-07-04T09:30:15", NY)), "2026-07-04T13:30:15.000Z");
  });

  it("handles the DST switch days", () => {
    // Spring forward 2026-03-08: 02:30 doesn't exist; it moves an hour later.
    assert.equal(iso(parseDateTimeLocal("2026-03-08T01:30", NY)), "2026-03-08T06:30:00.000Z");
    assert.equal(iso(parseDateTimeLocal("2026-03-08T02:30", NY)), "2026-03-08T07:30:00.000Z");
    assert.equal(iso(parseDateTimeLocal("2026-03-08T03:30", NY)), "2026-03-08T07:30:00.000Z");
    // Fall back 2026-11-01: 01:30 happens twice; the first (EDT) is used.
    assert.equal(iso(parseDateTimeLocal("2026-11-01T01:30", NY)), "2026-11-01T05:30:00.000Z");
    assert.equal(iso(parseDateTimeLocal("2026-11-01T03:00", NY)), "2026-11-01T08:00:00.000Z");
  });

  it("takes full ISO strings with a zone as-is", () => {
    assert.equal(iso(parseDateTimeLocal("2026-12-10T20:00:00Z", NY)), "2026-12-10T20:00:00.000Z");
    assert.equal(iso(parseDateTimeLocal("2026-12-10T20:00:00-05:00", NY)), "2026-12-11T01:00:00.000Z");
  });

  it("rejects values that aren't real times", () => {
    assert.equal(parseDateTimeLocal("2026-02-31T10:00", NY), null);
    assert.equal(parseDateTimeLocal("2026-12-10T24:00", NY), null);
    assert.equal(parseDateTimeLocal("2026-12-10", NY), null);
    assert.equal(parseDateTimeLocal("tomorrow", NY), null);
    assert.equal(parseDateTimeLocal("", NY), null);
  });
});

describe("dateKeyIn", () => {
  it("puts an evening job on the day staff meant", () => {
    // 01:00 UTC Dec 11 is still Dec 10 in New York.
    assert.equal(dateKeyIn(new Date("2026-12-11T01:00:00Z"), NY), "2026-12-10");
    assert.equal(dateKeyIn(new Date("2026-12-11T05:00:00Z"), NY), "2026-12-11");
  });
});

describe("toDateTimeLocalValue", () => {
  it("round-trips with parseDateTimeLocal", () => {
    for (const v of ["2026-12-10T20:00", "2026-07-04T00:15", "2026-03-08T03:30", "2026-11-01T23:59"]) {
      assert.equal(toDateTimeLocalValue(parseDateTimeLocal(v, NY), NY), v);
    }
    assert.equal(toDateTimeLocalValue(null, NY), "");
  });

  it("wallClockToDate and toDateTimeLocalValue agree across a year", () => {
    for (let month = 1; month <= 12; month++) {
      const d = wallClockToDate({ year: 2027, month, day: 15, hour: 18, minute: 45 }, NY);
      assert.equal(toDateTimeLocalValue(d, NY), `2027-${String(month).padStart(2, "0")}-15T18:45`);
    }
  });
});

describe("workspace zones", () => {
  it("reads a typed time in the workspace's zone", () => {
    const typed = "2026-07-04T20:00";
    assert.equal(iso(parseDateTimeLocal(typed, "America/Los_Angeles")), "2026-07-05T03:00:00.000Z");
    // Arizona has no daylight saving time.
    assert.equal(iso(parseDateTimeLocal(typed, "America/Phoenix")), "2026-07-05T03:00:00.000Z");
    assert.equal(iso(parseDateTimeLocal("2026-12-10T20:00", "America/Phoenix")), "2026-12-11T03:00:00.000Z");
  });

  it("round-trips a typed time in every zone Settings offers", () => {
    for (const { value } of TIME_ZONE_OPTIONS) {
      assert.equal(isTimeZone(value), true, value);
      for (const typed of ["2026-01-15T23:45", "2026-07-15T00:15"]) {
        assert.equal(toDateTimeLocalValue(parseDateTimeLocal(typed, value), value), typed, value);
      }
    }
  });

  it("rejects names that aren't zones", () => {
    for (const bad of ["", "Eastern", "America/Nowhere", "+05:00", "America/New_York'; --"]) {
      assert.equal(isTimeZone(bad), false, bad);
    }
  });
});

describe("addDaysToDateKey", () => {
  it("counts calendar days over months, years and clock changes", () => {
    assert.equal(addDaysToDateKey("2026-12-30", 30), "2027-01-29");
    assert.equal(addDaysToDateKey("2026-03-08", 1), "2026-03-09");
    assert.equal(addDaysToDateKey("2028-03-01", -1), "2028-02-29");
  });
});
