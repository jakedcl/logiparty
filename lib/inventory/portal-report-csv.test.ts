import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildPortalInventoryReportCsv,
  csvCell,
  formatHasPhoto,
  formatWarehouseLocationForCsv,
} from "./portal-report-csv";

const NY = "America/New_York";

describe("portal inventory report CSV", () => {
  it("escapes CSV special characters and formula prefixes", () => {
    assert.equal(csvCell("plain"), "plain");
    assert.equal(csvCell(`A "quote"`), `"A ""quote"""`);
    assert.equal(csvCell("=1+1"), `'=1+1`);
    assert.equal(csvCell("+SUM(A1)"), `'+SUM(A1)`);
    assert.equal(csvCell("-cmd"), `'-cmd`);
    assert.equal(csvCell("@evil"), `'@evil`);
  });

  it("formats empty location and photo flag", () => {
    assert.equal(formatWarehouseLocationForCsv(null), "");
    assert.equal(formatWarehouseLocationForCsv("  "), "");
    assert.equal(formatWarehouseLocationForCsv("Rack B3"), "Rack B3");
    assert.equal(formatHasPhoto(null), "No");
    assert.equal(formatHasPhoto(""), "No");
    assert.equal(formatHasPhoto("org/key.jpg"), "Yes");
  });

  it("builds header and data rows", () => {
    const csv = buildPortalInventoryReportCsv([
      {
        sku: "RB-12",
        name: "Cooler",
        totalQuantity: 4,
        warehouseLocation: "LIC · Rack B3",
        photoStorageKey: "k.jpg",
        createdAt: new Date("2026-06-15T18:30:00.000Z"),
      },
    ], NY);
    const lines = csv.trimEnd().split("\n");
    assert.equal(lines.length, 2);
    assert.equal(
      lines[0],
      "SKU,Item Name,Quantity,Warehouse Location,Has Photo,Updated At"
    );
    assert.ok(lines[1].startsWith("RB-12,Cooler,4"));
    assert.match(lines[1], /,Yes,/);
    assert.match(lines[1], /LIC · Rack B3/);
  });
});