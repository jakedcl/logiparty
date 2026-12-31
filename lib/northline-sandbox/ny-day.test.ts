import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dateKeyIn } from "@/lib/time/zone";
import { addCalendarDaysInNy, setNyDateKeyPreservingTime } from "./ny-day";

const NY = "America/New_York";

describe("NY civil-day arithmetic", () => {
  it("steps across midnight UTC without shifting local time", () => {
    const start = new Date("2026-11-09T14:00:00.000Z");
    const next = addCalendarDaysInNy(start, 1);
    assert.equal(dateKeyIn(next, NY), "2026-11-10");
    assert.equal(next.getUTCHours(), start.getUTCHours());
  });

  it("handles spring-forward day in New York", () => {
    const start = new Date("2026-03-07T15:00:00.000Z");
    const next = addCalendarDaysInNy(start, 2);
    assert.equal(dateKeyIn(next, NY), "2026-03-09");
  });

  it("preserves wall time when picking a date key", () => {
    const start = new Date("2026-11-09T14:00:00.000Z");
    const picked = setNyDateKeyPreservingTime(start, "2026-11-20");
    assert.equal(dateKeyIn(picked, NY), "2026-11-20");
    const w0 = dateKeyIn(start, NY);
    assert.notEqual(w0, "2026-11-20");
  });
});