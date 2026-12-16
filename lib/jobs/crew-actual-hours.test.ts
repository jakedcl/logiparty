import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ACTUAL_HOURS_MAX,
  aggregateActualHoursByPhaseRole,
  buildLaborInvoiceLinesFromActualHours,
  laborActualHoursLineDescription,
  mapDuplicatedCrewAssignments,
  parseActualHours,
  pickHourlyLaborRateCents,
  sumActualHours,
} from "./crew-actual-hours";

describe("parseActualHours", () => {
  it("accepts null and empty as clear", () => {
    assert.equal(parseActualHours(null), null);
    assert.equal(parseActualHours(""), null);
    assert.equal(parseActualHours("   "), null);
  });

  it("accepts up to two decimal places within range", () => {
    assert.equal(parseActualHours("6.5"), "6.5");
    assert.equal(parseActualHours("0"), "0");
    assert.equal(parseActualHours(String(ACTUAL_HOURS_MAX)), String(ACTUAL_HOURS_MAX));
  });

  it("rejects invalid formats and out of range", () => {
    assert.throws(() => parseActualHours("6.555"), /decimal places/);
    assert.throws(() => parseActualHours("-1"), /between 0/);
    assert.throws(() => parseActualHours("1000"), /between 0/);
    assert.throws(() => parseActualHours("abc"), /decimal places/);
  });
});

describe("aggregateActualHoursByPhaseRole", () => {
  it("sums hours per phase and role", () => {
    const groups = aggregateActualHoursByPhaseRole([
      { phase: "LoadIn", assignedRole: "Laborer", actualHours: "4" },
      { phase: "LoadIn", assignedRole: "Laborer", actualHours: "2.5" },
      { phase: "LoadOut", assignedRole: "Driver", actualHours: "3" },
      { phase: "LoadIn", assignedRole: "Lead", actualHours: null },
    ]);
    assert.equal(groups.length, 2);
    const loadInLaborer = groups.find(
      (g) => g.phase === "LoadIn" && g.assignedRole === "Laborer"
    );
    assert.equal(loadInLaborer?.totalHours, 6.5);
  });
});

describe("sumActualHours", () => {
  it("totals all positive rows", () => {
    assert.equal(
      sumActualHours([
        { phase: "LoadIn", assignedRole: "Laborer", actualHours: "1.5" },
        { phase: "LoadOut", assignedRole: "Laborer", actualHours: "2" },
      ]),
      3.5
    );
  });
});

describe("pickHourlyLaborRateCents", () => {
  const lines = [
    {
      kind: "labor",
      unit: "hour" as const,
      laborRole: "Laborer",
      unitPriceCents: 6500,
      isActive: true,
    },
    {
      kind: "labor",
      unit: "hour" as const,
      laborRole: null,
      unitPriceCents: 5000,
      isActive: true,
    },
  ];

  it("prefers role-specific hourly rate", () => {
    assert.equal(pickHourlyLaborRateCents("Laborer", lines), 6500);
  });

  it("falls back to generic hourly labor then zero", () => {
    assert.equal(pickHourlyLaborRateCents("Driver", lines), 5000);
    assert.equal(pickHourlyLaborRateCents("Driver", []), 0);
  });
});

describe("buildLaborInvoiceLinesFromActualHours", () => {
  it("builds labor lines with matched rate or zero", () => {
    const drafts = buildLaborInvoiceLinesFromActualHours({
      assignments: [
        { phase: "LoadIn", assignedRole: "Laborer", actualHours: "6.5" },
      ],
      rateLines: [
        {
          kind: "labor",
          unit: "hour",
          laborRole: "Laborer",
          unitPriceCents: 6500,
          isActive: true,
        },
      ],
    });
    assert.equal(drafts.length, 1);
    assert.equal(drafts[0]!.kind, "labor");
    assert.equal(drafts[0]!.quantity, "6.5");
    assert.equal(drafts[0]!.unitPriceCents, 6500);
    assert.equal(drafts[0]!.lineTotalCents, Math.round(6.5 * 6500));
    assert.equal(
      drafts[0]!.description,
      laborActualHoursLineDescription("LoadIn", "Laborer")
    );
  });

  it("uses zero unit rate when no rate card match", () => {
    const drafts = buildLaborInvoiceLinesFromActualHours({
      assignments: [
        { phase: "LoadOut", assignedRole: "Lead", actualHours: "2" },
      ],
      rateLines: [],
    });
    assert.equal(drafts[0]!.unitPriceCents, 0);
    assert.equal(drafts[0]!.lineTotalCents, 0);
  });
});

describe("mapDuplicatedCrewAssignments", () => {
  it("copies crew slots but clears actual hours", () => {
    const mapped = mapDuplicatedCrewAssignments(
      [
        {
          id: "a1",
          jobId: "job-old",
          orgId: "org-1",
          userId: "u1",
          phase: "LoadIn",
          assignedRole: "Laborer",
          actualHours: "8",
        },
      ],
      "job-new",
      "org-1",
      () => "a-new"
    );
    assert.equal(mapped[0]!.actualHours, null);
    assert.equal(mapped[0]!.jobId, "job-new");
  });
});