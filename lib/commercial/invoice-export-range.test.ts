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
    const r = resolveInvoiceExportRange({ from: "bad", to: "2026-12-31" });
    assert.match(r.from, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(r.to, "2026-12-31");
  });
});