import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildHandlingInvoiceLine,
  computeHandlingChargeCents,
  hasHandlingRateConfigured,
} from "./handling-billing";

describe("hasHandlingRateConfigured", () => {
  it("is true when either rate is positive", () => {
    assert.equal(
      hasHandlingRateConfigured({
        handlingPerReceiptCents: 500,
        handlingPerPieceCents: 0,
      }),
      true
    );
    assert.equal(
      hasHandlingRateConfigured({
        handlingPerReceiptCents: 0,
        handlingPerPieceCents: 25,
      }),
      true
    );
    assert.equal(
      hasHandlingRateConfigured({
        handlingPerReceiptCents: 0,
        handlingPerPieceCents: 0,
      }),
      false
    );
  });
});

describe("computeHandlingChargeCents", () => {
  it("adds per-receipt and per-piece fees", () => {
    const rates = {
      handlingPerReceiptCents: 1500,
      handlingPerPieceCents: 50,
    };
    assert.equal(computeHandlingChargeCents(rates, 10), 1500 + 50 * 10);
    assert.equal(computeHandlingChargeCents(rates, 0), 1500);
  });

  it("returns zero when both rates are zero", () => {
    assert.equal(
      computeHandlingChargeCents(
        { handlingPerReceiptCents: 0, handlingPerPieceCents: 0 },
        5
      ),
      0
    );
  });
});

describe("buildHandlingInvoiceLine", () => {
  it("builds a single flat fee line with combined total", () => {
    const line = buildHandlingInvoiceLine({
      receiptCreatedAt: "2026-03-15T12:00:00.000Z",
      itemSku: "CRATE-1",
      itemName: "Exhibit crate",
      quantityReceived: 4,
      rates: { handlingPerReceiptCents: 1000, handlingPerPieceCents: 100 },
      timeZone: "America/New_York",
    });
    assert.ok(line);
    assert.equal(line!.kind, "fee");
    assert.equal(line!.unit, "flat");
    assert.equal(line!.lineTotalCents, 1400);
    assert.match(line!.description, /CRATE-1/);
    assert.match(line!.description, /4 pcs/);
  });

  it("returns null when charge is zero", () => {
    const line = buildHandlingInvoiceLine({
      receiptCreatedAt: new Date(),
      itemSku: "X",
      itemName: "Y",
      quantityReceived: 3,
      rates: { handlingPerReceiptCents: 0, handlingPerPieceCents: 0 },
      timeZone: "America/New_York",
    });
    assert.equal(line, null);
  });
});