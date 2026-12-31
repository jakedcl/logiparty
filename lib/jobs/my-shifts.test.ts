import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { groupMyShifts, shiftsHeading, type ShiftJob } from "./my-shifts";

const NY = "America/New_York";
const now = new Date("2026-11-09T15:00:00Z"); // 10 AM in New York
const at = (iso: string) => new Date(iso);

function job(over: Partial<ShiftJob>): ShiftJob {
  return {
    id: "a",
    name: "A",
    status: "upcoming",
    clientCompanyName: "Client",
    phases: ["LoadIn", "LoadOut"],
    piecesOut: 0,
    loadInStart: at("2026-11-09T13:00:00Z"),
    loadInEnd: at("2026-11-09T17:00:00Z"),
    loadOutStart: at("2026-11-12T01:00:00Z"),
    loadOutEnd: at("2026-11-12T04:00:00Z"),
    ...over,
  };
}
const keys = (list: { key: string }[]) => list.map((s) => s.key);

describe("groupMyShifts", () => {
  it("lists shifts soonest first, undated last", () => {
    const { next } = groupMyShifts(
      [
        job({ id: "c", phases: ["LoadIn"], loadInStart: null, loadInEnd: null }),
        job({ id: "a" }),
        job({ id: "b", phases: ["LoadIn"], loadInStart: at("2026-11-10T13:00:00Z"), loadInEnd: null }),
      ],
      now,
      true
    );
    assert.deepEqual(keys(next), ["a-LoadIn", "b-LoadIn", "a-LoadOut", "c-LoadIn"]);
  });

  it("moves a finished shift to past while the other is still to come", () => {
    const later = at("2026-11-10T15:00:00Z");
    const { next, past } = groupMyShifts([job({})], later, true);
    assert.deepEqual(keys(next), ["a-LoadOut"]);
    assert.deepEqual(keys(past), ["a-LoadIn"]);
  });

  it("keeps cancelled and denied jobs apart", () => {
    const { next, past, off } = groupMyShifts(
      [job({ status: "cancelled" }), job({ id: "d", status: "denied", phases: ["LoadIn"] })],
      now,
      true
    );
    assert.equal(next.length + past.length, 0);
    assert.equal(off.length, 3);
  });

  it("raises finished jobs with items out only for people who can check in", () => {
    const done = job({ piecesOut: 4 });
    const later = at("2026-11-13T15:00:00Z");
    assert.deepEqual(groupMyShifts([done], later, true).leftOut, [done]);
    assert.equal(groupMyShifts([done], later, true).past.length, 0);
    assert.equal(groupMyShifts([done], later, false).leftOut.length, 0);
    assert.equal(groupMyShifts([done], later, false).past.length, 2);
    assert.equal(groupMyShifts([done], now, true).leftOut.length, 0);
  });
});

describe("shiftsHeading", () => {
  const heading = (jobs: ShiftJob[], when = now) =>
    shiftsHeading(groupMyShifts(jobs, when, true).next, when, NY);

  it("counts today's shifts in the company's time zone", () => {
    assert.equal(heading([job({})]), "1 shift today");
    // 8 PM on the 11th in New York is already the 12th in UTC.
    assert.equal(heading([job({})], at("2026-11-11T18:00:00Z")), "1 shift today");
  });
  it("names the next day, or says there is nothing", () => {
    assert.equal(heading([job({})], at("2026-11-10T15:00:00Z")), "Next shift Wed, Nov 11");
    assert.equal(heading([]), "No shifts coming up");
    assert.equal(
      heading([job({ phases: ["LoadIn"], loadInStart: null, loadInEnd: null })]),
      "Your next shift has no time yet"
    );
  });
});
