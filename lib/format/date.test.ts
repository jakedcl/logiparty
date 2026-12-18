import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BUSINESS_TIME_ZONE } from "@/lib/time/zone";
import {
  DISPLAY_LOCALE,
  formatDateTimeLocalDisplay,
  formatScannableWhen,
  formatShortTime,
} from "./date";

describe("format/date hydration safety", () => {
  it("uses a fixed display locale (not environment default)", () => {
    assert.equal(DISPLAY_LOCALE, "en-US");
  });

  it("formatShortTime matches en-US regardless of runtime default locale", () => {
    const at = new Date("2026-12-17T17:30:00.000Z"); // 12:30 PM Eastern
    const expected = at.toLocaleTimeString("en-US", {
      timeZone: BUSINESS_TIME_ZONE,
      hour: "numeric",
      minute: "2-digit",
    });
    assert.equal(formatShortTime(at), expected);
    assert.match(formatShortTime(at), /12:30/);
  });

  it("formatScannableWhen uses business-zone day keys for today", () => {
    const now = new Date("2026-12-17T15:00:00.000Z");
    const created = new Date("2026-12-17T14:00:00.000Z");
    assert.equal(formatScannableWhen(created, now), formatShortTime(created));
  });

  it("formatDateTimeLocalDisplay treats datetime-local as New York wall clock", () => {
    assert.match(formatDateTimeLocalDisplay("2026-12-10T10:00"), /10:00/);
    assert.equal(formatDateTimeLocalDisplay(""), "—");
  });
});