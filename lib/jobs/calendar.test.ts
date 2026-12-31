import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { eventsByDateKey, parseYearMonth, toCalendarEvents, todayKey } from "./calendar";

const NY = "America/New_York";

const label = (d: Date | string | null) => String(d);

describe("calendar day keys use New York time", () => {
  it("puts an 8 PM Eastern job on its own day, not the next (UTC) day", () => {
    const { events } = toCalendarEvents(
      [
        {
          id: "j1",
          name: "Evening gala",
          status: "upcoming",
          // 8 PM to 11:30 PM EST on Dec 10 = 01:00 to 04:30 UTC on Dec 11.
          jobStart: new Date("2026-12-11T01:00:00Z"),
          jobEnd: new Date("2026-12-11T04:30:00Z"),
        },
      ],
      label, NY);
    assert.equal(events[0].startKey, "2026-12-10");
    assert.equal(events[0].endKey, "2026-12-10");
    assert.deepEqual([...eventsByDateKey(events).keys()], ["2026-12-10"]);
  });

  it("spans every New York day a multi-day job covers", () => {
    const { events } = toCalendarEvents(
      [
        {
          id: "j2",
          name: "Festival",
          status: "upcoming",
          jobStart: new Date("2026-12-11T14:00:00Z"), // Dec 11, 9 AM
          jobEnd: new Date("2026-12-14T02:00:00Z"), // Dec 13, 9 PM
        },
      ],
      label, NY);
    assert.deepEqual([...eventsByDateKey(events).keys()], [
      "2026-12-11",
      "2026-12-12",
      "2026-12-13",
    ]);
  });

  it("knows it's still yesterday in New York late in the evening", () => {
    const at = new Date("2026-12-11T03:00:00Z"); // 10 PM Dec 10 Eastern
    assert.equal(todayKey(at, NY), "2026-12-10");
    assert.deepEqual(parseYearMonth(undefined, new Date("2027-01-01T02:00:00Z"), NY), {
      year: 2026,
      month: 12,
    });
  });
});
