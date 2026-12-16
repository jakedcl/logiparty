import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildInvoiceExportCsv,
  centsToDecimal,
  csvEscape,
} from "./invoice-export-csv";

describe("invoice export CSV", () => {
  it("formats cents as decimal dollars", () => {
    assert.equal(centsToDecimal(239250), "2392.50");
    assert.equal(centsToDecimal(0), "0.00");
  });

  it("escapes CSV special characters", () => {
    assert.equal(csvEscape(`A "quote"`), `"A ""quote"""`);
    assert.equal(csvEscape("plain"), "plain");
  });

  it("emits invoice rows and nested payment rows", () => {
    const csv = buildInvoiceExportCsv({
      invoices: [
        {
          invoiceNumber: "INV-1",
          clientName: "Acme",
          issueDate: "2026-01-15",
          dueDate: "2026-02-14",
          sentDate: "2026-01-16",
          status: "partially_paid",
          currency: "USD",
          subtotalCents: 100000,
          taxCents: 8750,
          totalCents: 108750,
          amountPaidCents: 50000,
        },
      ],
      payments: [
        {
          invoiceNumber: "INV-1",
          clientName: "Acme",
          issueDate: "2026-01-15",
          dueDate: "2026-02-14",
          sentDate: "2026-01-16",
          status: "partially_paid",
          currency: "USD",
          subtotalCents: 100000,
          taxCents: 8750,
          totalCents: 108750,
          amountPaidCents: 50000,
          paymentDate: "2026-01-20",
          paymentAmountCents: 50000,
          paymentMethod: "check",
        },
      ],
    });

    const lines = csv.trim().split("\n");
    assert.equal(lines.length, 3);
    assert.ok(lines[0].startsWith("record_type,invoice_number"));
    assert.ok(lines[1].startsWith("invoice,INV-1"));
    assert.ok(lines[2].startsWith("payment,INV-1"));
    assert.match(lines[1], /1087\.50/);
    assert.match(lines[2], /check/);
  });
});