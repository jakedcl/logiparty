import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildStorageInvoiceLines,
  computeStorageChargeCents,
  computeStoredUnitCount,
  formatStorageBillingMonthLabel,
  hasStorageRateConfigured,
  parseStorageBillingMonth,
  storageBillingIssueDate,
} from "./storage-billing";

describe("parseStorageBillingMonth", () => {
  it("accepts YYYY-MM", () => {
    assert.equal(parseStorageBillingMonth("2026-01"), "2026-01");
    assert.equal(parseStorageBillingMonth(" 2026-12 "), "2026-12");
  });

  it("rejects invalid months", () => {
    assert.equal(parseStorageBillingMonth("2026-13"), null);
    assert.equal(parseStorageBillingMonth("26-01"), null);
    assert.equal(parseStorageBillingMonth("2026/01"), null);
  });
});

describe("formatStorageBillingMonthLabel", () => {
  it("formats English month name", () => {
    assert.equal(formatStorageBillingMonthLabel("2026-01"), "January 2026");
  });
});

describe("computeStoredUnitCount", () => {
  it("sums non-negative quantities", () => {
    assert.equal(computeStoredUnitCount([10, 0, 5]), 15);
    assert.equal(computeStoredUnitCount([-1, 3]), 3);
  });
});

describe("hasStorageRateConfigured", () => {
  it("is true when either rate is positive", () => {
    assert.equal(
      hasStorageRateConfigured({ monthlyFlatCents: 0, monthlyPerUnitCents: 100 }),
      true
    );
    assert.equal(
      hasStorageRateConfigured({ monthlyFlatCents: 5000, monthlyPerUnitCents: 0 }),
      true
    );
    assert.equal(
      hasStorageRateConfigured({ monthlyFlatCents: 0, monthlyPerUnitCents: 0 }),
      false
    );
  });
});

describe("computeStorageChargeCents", () => {
  it("adds flat and per-unit components", () => {
    const rates = { monthlyFlatCents: 10_000, monthlyPerUnitCents: 250 };
    assert.equal(computeStorageChargeCents(rates, 40), 10_000 + 250 * 40);
    assert.equal(computeStorageChargeCents(rates, 0), 10_000);
  });

  it("skips per-unit when rate or count is zero", () => {
    const rates = { monthlyFlatCents: 0, monthlyPerUnitCents: 250 };
    assert.equal(computeStorageChargeCents(rates, 0), 0);
    assert.equal(computeStorageChargeCents(rates, 4), 1000);
  });
});

describe("buildStorageInvoiceLines", () => {
  it("emits separate flat and per-unit fee lines", () => {
    const lines = buildStorageInvoiceLines({
      storageBillingMonth: "2026-03",
      rates: { monthlyFlatCents: 5000, monthlyPerUnitCents: 100 },
      storedUnitCount: 12,
    });
    assert.equal(lines.length, 2);
    assert.equal(lines[0]!.kind, "fee");
    assert.equal(lines[0]!.unit, "flat");
    assert.equal(lines[1]!.quantity, "12");
    assert.equal(lines[1]!.lineTotalCents, 1200);
  });

  it("returns empty when charge is zero", () => {
    const lines = buildStorageInvoiceLines({
      storageBillingMonth: "2026-01",
      rates: { monthlyFlatCents: 0, monthlyPerUnitCents: 50 },
      storedUnitCount: 0,
    });
    assert.equal(lines.length, 0);
  });
});

describe("storageBillingIssueDate", () => {
  it("is the first day of the month", () => {
    assert.equal(storageBillingIssueDate("2026-06"), "2026-06-01");
  });
});