import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildDamageLossInvoiceLine,
  buildDamageLossInvoiceLines,
  existingDamageLossLineUpdate,
  reconcileReturnCounts,
} from "./return-checkin";

describe("reconcileReturnCounts", () => {
  it("accepts partial check-in", () => {
    const r = reconcileReturnCounts({
      quantityLoaded: 10,
      quantityReturned: 6,
      quantityMissing: 2,
      quantityDamaged: 0,
    });
    assert.equal(r.accounted, 8);
    assert.equal(r.unaccounted, 2);
    assert.equal(r.isFull, false);
  });

  it("marks full reconciliation", () => {
    const r = reconcileReturnCounts({
      quantityLoaded: 5,
      quantityReturned: 3,
      quantityMissing: 1,
      quantityDamaged: 1,
    });
    assert.equal(r.isFull, true);
    assert.equal(r.unaccounted, 0);
  });

  it("rejects over-counting", () => {
    assert.throws(
      () =>
        reconcileReturnCounts({
          quantityLoaded: 4,
          quantityReturned: 3,
          quantityMissing: 2,
          quantityDamaged: 0,
        }),
      /cannot exceed loaded/
    );
  });
});

describe("buildDamageLossInvoiceLine", () => {
  it("builds description with SKU and breakdown", () => {
    const line = buildDamageLossInvoiceLine({
      jobInventoryLineId: "line-1",
      itemSku: "SKU-9",
      itemName: "Velvet drape",
      quantityMissing: 2,
      quantityDamaged: 1,
    });
    assert.ok(line);
    assert.equal(line!.quantity, "3");
    assert.equal(line!.kind, "damage_loss");
    assert.equal(line!.unitPriceCents, 0);
    assert.match(line!.description, /SKU-9/);
    assert.match(line!.description, /2 missing/);
    assert.match(line!.description, /1 damaged/);
  });

  it("returns null when no missing or damaged", () => {
    assert.equal(
      buildDamageLossInvoiceLine({
        jobInventoryLineId: "line-1",
        itemSku: null,
        itemName: "Case",
        quantityMissing: 0,
        quantityDamaged: 0,
      }),
      null
    );
  });
});

describe("existingDamageLossLineUpdate", () => {
  it("keeps unit price and recomputes line total for re-sync", () => {
    const patch = existingDamageLossLineUpdate({
      existingUnitPriceCents: 2500,
      description: "SKU-1 — Item (2 missing)",
      quantity: "3",
    });
    assert.equal(patch.unitPriceCents, 2500);
    assert.equal(patch.lineTotalCents, 7500);
    assert.equal(patch.description, "SKU-1 — Item (2 missing)");
    assert.equal(patch.quantity, "3");
  });

  it("zeros line total when price was never set", () => {
    const patch = existingDamageLossLineUpdate({
      existingUnitPriceCents: 0,
      description: "Item (1 damaged)",
      quantity: "1",
    });
    assert.equal(patch.unitPriceCents, 0);
    assert.equal(patch.lineTotalCents, 0);
  });
});

describe("buildDamageLossInvoiceLines", () => {
  it("includes only lines with claims", () => {
    const lines = buildDamageLossInvoiceLines([
      {
        jobInventoryLineId: "a",
        itemSku: "A",
        itemName: "One",
        quantityMissing: 1,
        quantityDamaged: 0,
      },
      {
        jobInventoryLineId: "b",
        itemSku: "B",
        itemName: "Two",
        quantityMissing: 0,
        quantityDamaged: 0,
      },
    ]);
    assert.equal(lines.length, 1);
    assert.equal(lines[0]!.jobInventoryLineId, "a");
  });
});