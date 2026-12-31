import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { activeJobsFooter, summarizeSchedule } from "./next-job";
import { wallClockToDate } from "@/lib/time/zone";

const NY = "America/New_York";

const ny = (month: number, day: number, hour = 9) =>
  wallClockToDate({ year: 2026, month, day, hour, minute: 0 }, NY);
const job = (
  jobStart: Date | null,
  jobEnd: Date | null = null,
  loadOutEnd: Date | null = null
) => ({ jobStart, jobEnd, loadOutEnd });

/** Monday, Nov 9 2026, 10 AM in New York. */
const now = ny(11, 9, 10);
const overdue = job(ny(11, 4), ny(11, 5));

describe("activeJobsFooter", () => {
  it("skips an overdue job and shows the next one from now on", () => {
    const jobs = [job(ny(11, 13)), overdue, job(ny(11, 11))];
    assert.equal(summarizeSchedule(jobs, now, NY).next?.job, jobs[2]);
    assert.equal(activeJobsFooter(jobs, now, NY), "2 this week · next Wed, Nov 11");
  });

  it("says today for a job starting later today, by the New York day", () => {
    // 11 PM in New York is already Nov 10 in UTC.
    assert.equal(
      activeJobsFooter([job(ny(11, 9, 23))], now, NY),
      "1 this week · next today"
    );
  });

  it("counts seven New York days, whatever the time of day", () => {
    const jobs = [job(ny(11, 15, 23)), job(ny(11, 16, 0))];
    assert.equal(activeJobsFooter(jobs, now, NY), "1 this week · next Sun, Nov 15");
  });

  it("still names the next job when it is more than a week out", () => {
    assert.equal(activeJobsFooter([job(ny(11, 25))], now, NY), "next Wed, Nov 25");
  });

  it("shows a job under way beside the next one, not as the next one", () => {
    const running = job(ny(11, 8), ny(11, 10));
    assert.equal(
      activeJobsFooter([running, job(ny(11, 11))], now, NY),
      "1 under way · 1 this week · next Wed, Nov 11"
    );
    assert.equal(activeJobsFooter([running, overdue], now, NY), "1 under way");
  });

  it("is under way until load-out ends, or through the start day with no end", () => {
    const loadingOut = job(ny(11, 7), ny(11, 8), ny(11, 9, 12));
    const noEnd = job(ny(11, 9, 8));
    const noEndYesterday = job(ny(11, 8, 8));
    const s = summarizeSchedule([loadingOut, noEnd, noEndYesterday], now, NY);
    assert.deepEqual([s.underWay, s.overdue], [2, 1]);
  });

  it("shows no past date when only overdue jobs exist", () => {
    assert.equal(activeJobsFooter([overdue], now, NY), "1 past end date");
  });

  it("falls back to the count when nothing has a date", () => {
    assert.equal(activeJobsFooter([job(null)], now, NY), "1 upcoming or ready");
    assert.equal(activeJobsFooter([], now, NY), "0 upcoming or ready");
  });
});
