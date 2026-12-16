import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  chunkArray,
  INVENTORY_CSV_IMPORT_BATCH_SIZE,
  INVENTORY_CSV_MAX_ROWS,
  parseAndValidateInventoryCsv,
  parseCsvRow,
  planInventoryCsvImport,
} from "./csv-import";

describe("inventory CSV import", () => {
  it("parses quoted CSV fields", () => {
    assert.deepEqual(parseCsvRow('a,"b,c",d'), ["a", "b,c", "d"]);
    assert.deepEqual(parseCsvRow('"say ""hi"""'), ['say "hi"']);
  });

  it("accepts total_quantity or quantity header", () => {
    const a = parseAndValidateInventoryCsv(
      "sku,name,total_quantity\nA1,Widget,3"
    );
    assert.equal(a.errors.length, 0);
    assert.equal(a.validRows[0].totalQuantity, 3);

    const b = parseAndValidateInventoryCsv("sku,name,quantity\nA1,Widget,3");
    assert.equal(b.errors.length, 0);
    assert.equal(b.validRows[0].sku, "A1");
  });

  it("normalizes SKU and trims warehouse location", () => {
    const result = parseAndValidateInventoryCsv(
      "sku,name,total_quantity,warehouse_location\n ab-1 ,Name,1,  Rack B3  "
    );
    assert.equal(result.errors.length, 0);
    assert.equal(result.validRows[0].sku, "AB-1");
    assert.equal(result.validRows[0].warehouseLocation, "Rack B3");
  });

  it("reports row-level validation errors", () => {
    const result = parseAndValidateInventoryCsv(
      [
        "sku,name,total_quantity",
        ",Missing sku,1",
        "SKU2,,2",
        "SKU3,Name,abc",
        "SKU4,Name,-1",
      ].join("\n")
    );
    assert.equal(result.validRows.length, 0);
    assert.ok(result.errors.some((e) => e.line === 2 && /SKU/i.test(e.reason)));
    assert.ok(result.errors.some((e) => e.line === 3 && /Name/i.test(e.reason)));
    assert.ok(
      result.errors.some((e) => e.line === 4 && /Quantity/i.test(e.reason))
    );
    assert.ok(
      result.errors.some((e) => e.line === 5 && /Quantity/i.test(e.reason))
    );
  });

  it("flags duplicate SKUs within the CSV", () => {
    const result = parseAndValidateInventoryCsv(
      [
        "sku,name,total_quantity",
        "DUP,First,1",
        "dup,Second,2",
        "OTHER,Third,1",
      ].join("\n")
    );
    assert.equal(result.validRows.length, 2);
    assert.equal(result.validRows[0].sku, "DUP");
    assert.equal(result.validRows[1].sku, "OTHER");
    const dupErr = result.errors.find((e) => e.line === 3);
    assert.ok(dupErr);
    assert.match(dupErr!.reason, /line 2/);
  });

  it("enforces row cap", () => {
    const rows = ["sku,name,total_quantity"];
    for (let i = 0; i < INVENTORY_CSV_MAX_ROWS + 1; i++) {
      rows.push(`S${i},Item,1`);
    }
    const result = parseAndValidateInventoryCsv(rows.join("\n"));
    assert.equal(result.validRows.length, 0);
    assert.ok(result.errors[0].reason.includes("Too many rows"));
  });

  it("plans skip vs update for existing SKUs", () => {
    const rows = parseAndValidateInventoryCsv(
      "sku,name,total_quantity\nNEW,One,1\nOLD,Two,2"
    ).validRows;
    const existing = new Map([
      ["OLD", { id: "id-old", sku: "OLD" }],
    ]);
    const skipOps = planInventoryCsvImport(rows, existing, "skip");
    assert.equal(skipOps.filter((o) => o.kind === "insert").length, 1);
    assert.equal(skipOps.filter((o) => o.kind === "skip").length, 1);

    const updateOps = planInventoryCsvImport(rows, existing, "update");
    assert.equal(updateOps.filter((o) => o.kind === "update").length, 1);
  });

  it("chunks operations into batches of 100", () => {
    const items = Array.from({ length: 250 }, (_, i) => i);
    const chunks = chunkArray(items, INVENTORY_CSV_IMPORT_BATCH_SIZE);
    assert.equal(chunks.length, 3);
    assert.equal(chunks[0].length, 100);
    assert.equal(chunks[1].length, 100);
    assert.equal(chunks[2].length, 50);
  });

  it("imports 100 valid rows without errors", () => {
    const lines = ["sku,name,total_quantity"];
    for (let i = 0; i < 100; i++) {
      lines.push(`BULK-${i},Item ${i},${i}`);
    }
    const result = parseAndValidateInventoryCsv(lines.join("\n"));
    assert.equal(result.errors.length, 0);
    assert.equal(result.validRows.length, 100);
  });
});