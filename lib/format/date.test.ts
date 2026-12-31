import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DEFAULT_TIME_ZONE } from "@/lib/time/zone";
import {
  DISPLAY_LOCALE,
  formatDateTimeLocalDisplay,
  formatJobDateTime,
  formatScannableWhen,
  formatShortTime,
} from "./date";

const NY = "America/New_York";

describe("format/date hydration safety", () => {
  it("uses a fixed display locale (not environment default)", () => {
    assert.equal(DISPLAY_LOCALE, "en-US");
  });

  it("formatShortTime matches en-US regardless of runtime default locale", () => {
    const at = new Date("2026-12-17T17:30:00.000Z"); // 12:30 PM Eastern
    const expected = at.toLocaleTimeString("en-US", {
      timeZone: DEFAULT_TIME_ZONE,
      hour: "numeric",
      minute: "2-digit",
    });
    assert.equal(formatShortTime(at, NY), expected);
    assert.match(formatShortTime(at, NY), /12:30/);
  });

  it("formatScannableWhen uses business-zone day keys for today", () => {
    const now = new Date("2026-12-17T15:00:00.000Z");
    const created = new Date("2026-12-17T14:00:00.000Z");
    assert.equal(formatScannableWhen(created, NY, now), formatShortTime(created, NY));
  });

  it("formatDateTimeLocalDisplay treats datetime-local as New York wall clock", () => {
    assert.match(formatDateTimeLocalDisplay("2026-12-10T10:00", NY), /10:00/);
    assert.equal(formatDateTimeLocalDisplay("", NY), "—");
  });

  it("shows the same moment in each workspace's own time and day", () => {
    const at = new Date("2026-12-11T04:30:00.000Z");
    assert.match(formatJobDateTime(at, NY), /Dec 10, 2026.*11:30/);
    assert.match(formatJobDateTime(at, "America/Los_Angeles"), /Dec 10, 2026.*8:30/);
    assert.match(formatJobDateTime(at, "Europe/London"), /Dec 11, 2026.*4:30/);
  });

  it("picks today and yesterday by the workspace's day", () => {
    // 1 AM Friday in New York is still 10 PM Thursday in Los Angeles.
    const now = new Date("2026-12-11T06:00:00.000Z");
    const at = new Date("2026-12-10T20:00:00.000Z");
    assert.match(formatScannableWhen(at, NY, now), /^Yesterday · 3:00/);
    assert.match(formatScannableWhen(at, "America/Los_Angeles", now), /^12:00/);
  });
});