import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeCommercialTotals,
  formatCents,
  lineTotalFromQtyPrice,
  parseDollarsToCents,
  type LineForTotals,
} from "./money";
import { formatDocumentNumber } from "./numbering";

describe("parseDollarsToCents", () => {
  it("parses plain, formatted and signed amounts", () => {
    assert.equal(parseDollarsToCents("12"), 1200);
    assert.equal(parseDollarsToCents("$1,234.50"), 123450);
    assert.equal(parseDollarsToCents("  0.99 "), 99);
    assert.equal(parseDollarsToCents(".5"), 50);
    assert.equal(parseDollarsToCents("5."), 500);
    assert.equal(parseDollarsToCents("-5.5"), -550);
    assert.equal(parseDollarsToCents("+3"), 300);
    assert.equal(parseDollarsToCents(""), 0);
    assert.equal(parseDollarsToCents("   "), 0);
    assert.equal(parseDollarsToCents("$"), 0); // symbol stripped, nothing left
  });

  it("is exact where floating point is not", () => {
    // 19.99 * 100 === 1998.9999999999998 and 1.005 * 100 === 100.49999999999999
    assert.equal(parseDollarsToCents("19.99"), 1999);
    assert.equal(parseDollarsToCents("1.005"), 101);
    assert.equal(parseDollarsToCents("0.07"), 7);
    assert.equal(parseDollarsToCents("1.15"), 115);
  });

  it("rounds half up on the third decimal", () => {
    assert.equal(parseDollarsToCents("1.004"), 100);
    assert.equal(parseDollarsToCents("1.0049"), 100);
    assert.equal(parseDollarsToCents("1.005"), 101);
    assert.equal(parseDollarsToCents("1.0051"), 101);
    assert.equal(parseDollarsToCents("-1.005"), -101);
  });

  it("rejects things that are not plain decimal amounts", () => {
    for (const bad of ["abc", "1e3", "0x10", "Infinity", "NaN", "1.2.3", "--5", ".", "-", "1 000"]) {
      assert.throws(() => parseDollarsToCents(bad), /Invalid amount/, bad);
    }
  });

  it("rejects amounts too large to represent exactly", () => {
    assert.throws(() => parseDollarsToCents("99999999999999999999"), /Invalid amount/);
  });
});

describe("lineTotalFromQtyPrice", () => {
  it("multiplies and rounds to whole cents", () => {
    assert.equal(lineTotalFromQtyPrice(3, 1999), 5997);
    assert.equal(lineTotalFromQtyPrice(1.5, 333), 500);
    assert.equal(lineTotalFromQtyPrice(0, 1999), 0);
  });
});

describe("computeCommercialTotals", () => {
  const line = (
    lineTotalCents: number,
    taxable: boolean,
    kind = "item"
  ): LineForTotals => ({ lineTotalCents, taxable, kind });

  it("sums lines and applies tax only to taxable lines", () => {
    const totals = computeCommercialTotals({
      lines: [line(10000, true), line(5000, false)],
      defaultTaxRateBps: 800, // 8%
    });
    assert.deepEqual(totals, {
      subtotalCents: 15000,
      taxCents: 800,
      totalCents: 15800,
    });
  });

  it("rounds tax to the nearest cent", () => {
    const totals = computeCommercialTotals({
      lines: [line(1999, true)],
      defaultTaxRateBps: 875, // 8.75% of 19.99 = 1.749125
    });
    assert.equal(totals.taxCents, 175);
    assert.equal(totals.totalCents, 2174);
  });

  it("ignores tax and deposit lines when summing", () => {
    const totals = computeCommercialTotals({
      lines: [line(10000, true), line(999, true, "tax"), line(2500, false, "deposit")],
      defaultTaxRateBps: 0,
    });
    assert.deepEqual(totals, { subtotalCents: 10000, taxCents: 0, totalCents: 10000 });
  });

  it("takes a discount off the taxable amount", () => {
    const totals = computeCommercialTotals({
      lines: [line(10000, true), line(-1000, true, "discount")],
      defaultTaxRateBps: 1000,
    });
    assert.deepEqual(totals, { subtotalCents: 9000, taxCents: 900, totalCents: 9900 });
  });

  it("splits a discount pro rata between taxable and non-taxable lines", () => {
    for (const discountTaxable of [true, false]) {
      const totals = computeCommercialTotals({
        lines: [line(10000, true), line(30000, false), line(-4000, discountTaxable, "discount")],
        defaultTaxRateBps: 1000, // a quarter of $40 off: 10% of $90
      });
      assert.deepEqual(totals, { subtotalCents: 36000, taxCents: 900, totalCents: 36900 });
    }
  });

  it("rounds the split to whole cents, half up, in any line order", () => {
    const lines = [line(100, true), line(100, false), line(-1, true, "discount")];
    for (const ordered of [lines, [...lines].reverse()]) {
      // Half a cent of discount rounds to one, so 99 cents are taxed.
      const totals = computeCommercialTotals({ lines: ordered, defaultTaxRateBps: 10000 });
      assert.deepEqual(totals, { subtotalCents: 199, taxCents: 99, totalCents: 298 });
    }
    // Two small discounts are the same as one big one.
    const split = [line(100, true), line(200, false), line(-1, true, "discount"), line(-1, true, "discount")];
    const whole = [line(100, true), line(200, false), line(-2, true, "discount")];
    assert.deepEqual(
      computeCommercialTotals({ lines: split, defaultTaxRateBps: 10000 }),
      computeCommercialTotals({ lines: whole, defaultTaxRateBps: 10000 })
    );
  });

  it("stays exact for the largest amounts a column can hold", () => {
    const max = 2147483647;
    const totals = computeCommercialTotals({
      lines: [line(max, true), line(max, false), line(-max, true, "discount")],
      defaultTaxRateBps: 10000,
    });
    assert.equal(totals.taxCents, max - 1073741824);
  });

  it("never charges negative tax", () => {
    const tax = (lines: LineForTotals[]) =>
      computeCommercialTotals({ lines, defaultTaxRateBps: 1000 }).taxCents;
    assert.equal(tax([line(1000, true), line(-5000, true, "discount")]), 0);
    assert.equal(tax([line(-1000, true, "adjustment")]), 0);
    assert.equal(tax([line(5000, false), line(-1000, true, "discount")]), 0);
    assert.equal(tax([line(-1000, true, "discount")]), 0);
    // A non-taxable credit can't push the taxable share past the whole discount.
    assert.equal(tax([line(10000, true), line(-9000, false), line(-1000, true, "discount")]), 900);
  });

  it("handles no lines", () => {
    assert.deepEqual(computeCommercialTotals({ lines: [], defaultTaxRateBps: 800 }), {
      subtotalCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });
});

describe("formatCents / formatDocumentNumber", () => {
  it("formats USD", () => {
    assert.equal(formatCents(123450), "$1,234.50");
    assert.equal(formatCents(-550), "-$5.50");
    assert.equal(formatCents(0), "$0.00");
  });

  it("pads document numbers and embeds the year", () => {
    assert.equal(formatDocumentNumber("INV", 7, 2026), "INV-2026-0007");
    assert.equal(formatDocumentNumber("Q", 12345, 2026), "Q-2026-12345");
  });
});
