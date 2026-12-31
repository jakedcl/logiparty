import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  describeConflicts,
  findInventoryConflicts,
  needsGoodsBack,
  needsLockCheck,
  startsHoldingLocks,
  type DemandLine,
} from "./activation";
import { isLockingStatus } from "./status";

const m = (entries: [string, number][]) => new Map(entries);

describe("startsHoldingLocks", () => {
  it("is true when a non-locking job becomes upcoming or ready", () => {
    assert.equal(startsHoldingLocks("draft", "upcoming"), true);
    assert.equal(startsHoldingLocks("draft", "ready"), true);
    assert.equal(startsHoldingLocks("denied", "upcoming"), true);
    assert.equal(startsHoldingLocks("completed", "upcoming"), true);
  });

  it("is false when it already holds locks or will not", () => {
    assert.equal(startsHoldingLocks("upcoming", "ready"), false);
    assert.equal(startsHoldingLocks("ready", "upcoming"), false);
    assert.equal(startsHoldingLocks("draft", "draft"), false);
    assert.equal(startsHoldingLocks("upcoming", "completed"), false);
  });

  it("matches the lock model statuses", () => {
    assert.equal(isLockingStatus("upcoming"), true);
    assert.equal(isLockingStatus("ready"), true);
    assert.equal(isLockingStatus("draft"), false);
  });
});

describe("needsGoodsBack", () => {
  const now = new Date("2026-06-10T12:00:00Z");
  const past = new Date("2026-06-09T12:00:00Z");
  const soon = new Date("2026-06-11T12:00:00Z");
  const later = new Date("2026-06-20T12:00:00Z");
  const live = { status: "ready" as const, loadOutEnd: soon };

  it("covers closing a live job, even one already past load-out", () => {
    for (const status of ["completed", "draft", "denied"] as const) {
      assert.ok(needsGoodsBack(live, { ...live, status }, now), status);
      assert.ok(needsGoodsBack({ ...live, loadOutEnd: past }, { status, loadOutEnd: past }, now), status);
    }
  });

  it("covers ending load-out in the past", () => {
    assert.ok(needsGoodsBack(live, { ...live, loadOutEnd: past }, now));
    assert.ok(needsGoodsBack({ ...live, loadOutEnd: null }, { ...live, loadOutEnd: past }, now));
  });

  it("leaves every other edit alone", () => {
    for (const loadOutEnd of [soon, later, null]) {
      assert.equal(needsGoodsBack(live, { status: "upcoming", loadOutEnd }, now), null);
    }
    const late = { ...live, loadOutEnd: past };
    assert.equal(needsGoodsBack(late, late, now), null);
    assert.equal(needsGoodsBack({ status: "completed", loadOutEnd: past }, { status: "draft", loadOutEnd: past }, now), null);
  });
});

describe("needsLockCheck", () => {
  const now = new Date("2026-11-09T12:00:00-05:00");
  const past = new Date("2026-11-08T12:00:00-05:00");
  const future = new Date("2026-11-10T12:00:00-05:00");

  it("is true when an ended live job is moved forward or loses its end", () => {
    const ended = { status: "ready", loadOutEnd: past } as const;
    assert.equal(needsLockCheck(ended, { status: "ready", loadOutEnd: future }, now), true);
    assert.equal(needsLockCheck(ended, { status: "ready", loadOutEnd: null }, now), true);
  });

  it("is false while the job keeps holding locks, or holds none after", () => {
    const live = { status: "upcoming", loadOutEnd: future } as const;
    assert.equal(needsLockCheck(live, { status: "ready", loadOutEnd: null }, now), false);
    assert.equal(needsLockCheck(live, { status: "upcoming", loadOutEnd: past }, now), false);
    assert.equal(needsLockCheck(live, { status: "completed", loadOutEnd: future }, now), false);
  });

  it("is true for a normal activation", () => {
    assert.equal(
      needsLockCheck({ status: "draft", loadOutEnd: null }, { status: "upcoming", loadOutEnd: null }, now),
      true
    );
  });
});

describe("findInventoryConflicts", () => {
  const line = (itemId: string, quantity: number): DemandLine => ({
    itemType: "client",
    itemId,
    quantity,
  });

  it("returns nothing when demand fits", () => {
    const out = findInventoryConflicts({
      lines: [line("a", 4)],
      totals: m([["client:a", 10]]),
      lockedElsewhere: m([["client:a", 6]]),
    });
    assert.deepEqual(out, []);
  });

  it("flags demand over what other jobs leave free (the double-booking case)", () => {
    const out = findInventoryConflicts({
      lines: [line("a", 10)],
      totals: m([["client:a", 10]]),
      lockedElsewhere: m([["client:a", 10]]),
    });
    assert.equal(out.length, 1);
    assert.deepEqual(
      { needed: out[0].needed, available: out[0].available },
      { needed: 10, available: 0 }
    );
  });

  it("sums several lines for the same item before comparing", () => {
    const out = findInventoryConflicts({
      lines: [line("a", 6), line("a", 6)],
      totals: m([["client:a", 10]]),
      lockedElsewhere: m([]),
    });
    assert.equal(out.length, 1);
    assert.equal(out[0].needed, 12);
  });

  it("keeps client and org items with the same id separate", () => {
    const out = findInventoryConflicts({
      lines: [
        { itemType: "client", itemId: "x", quantity: 5 },
        { itemType: "org", itemId: "x", quantity: 5 },
      ],
      totals: m([
        ["client:x", 5],
        ["org:x", 5],
      ]),
      lockedElsewhere: m([]),
    });
    assert.deepEqual(out, []);
  });

  it("treats a missing catalog row as zero available", () => {
    const out = findInventoryConflicts({
      lines: [line("gone", 1)],
      totals: m([]),
      lockedElsewhere: m([]),
    });
    assert.equal(out.length, 1);
  });
});

describe("describeConflicts", () => {
  it("names inventory and vehicle problems", () => {
    const text = describeConflicts(
      [
        {
          itemType: "client",
          itemId: "a",
          needed: 8,
          total: 10,
          lockedElsewhere: 5,
          available: 5,
        },
      ],
      [{ vehicleName: "Van 1", jobName: "Pier Gala" }]
    );
    assert.match(text, /8 needed but only 5 available/);
    assert.match(text, /Van 1 is booked on Pier Gala/);
  });
});
