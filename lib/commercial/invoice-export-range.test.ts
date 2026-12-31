import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isInvoiceExportDateKey,
  resolveInvoiceExportRange,
} from "./invoice-export-range";

describe("invoice export range", () => {
  it("accepts YYYY-MM-DD date keys only", () => {
    assert.equal(isInvoiceExportDateKey("2026-01-15"), true);
    assert.equal(isInvoiceExportDateKey("2026-1-15"), false);
    assert.equal(isInvoiceExportDateKey("not-a-date"), false);
  });

  it("ignores invalid query params and falls back to defaults", () => {
    const r = resolveInvoiceExportRange(
      { from: "bad", to: "2026-12-31" },
      new Date("2026-12-31T04:30:00Z"),
      "America/New_York"
    );
    // 11:30 PM on Dec 30 in New York, less 90 days.
    assert.equal(r.from, "2026-10-01");
    assert.equal(r.to, "2026-12-31");
  });
});