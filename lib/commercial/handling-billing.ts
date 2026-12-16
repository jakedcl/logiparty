import { lineTotalFromQtyPrice } from "@/lib/commercial/money";
import type { CommercialLineKind, RateUnit } from "@/lib/db/schema";

export type ClientHandlingRates = {
  handlingPerReceiptCents: number;
  handlingPerPieceCents: number;
};

export function hasHandlingRateConfigured(rates: ClientHandlingRates): boolean {
  return rates.handlingPerReceiptCents > 0 || rates.handlingPerPieceCents > 0;
}

export function computeHandlingChargeCents(
  rates: ClientHandlingRates,
  quantityReceived: number
): number {
  let total = 0;
  if (rates.handlingPerReceiptCents > 0) {
    total += rates.handlingPerReceiptCents;
  }
  const pieces = Math.max(0, quantityReceived);
  if (rates.handlingPerPieceCents > 0 && pieces > 0) {
    total += lineTotalFromQtyPrice(pieces, rates.handlingPerPieceCents);
  }
  return total;
}

export type HandlingInvoiceLineDraft = {
  kind: CommercialLineKind;
  description: string;
  quantity: string;
  unit: RateUnit;
  unitPriceCents: number;
  lineTotalCents: number;
  taxable: boolean;
};

/** Format receipt timestamp for invoice line copy (UTC date slice). */
export function formatHandlingReceiptDate(createdAt: Date | string): string {
  const d = typeof createdAt === "string" ? new Date(createdAt) : createdAt;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

/**
 * One combined `fee` line per inbound receipt. Returns null when the charge would be $0.
 */
export function buildHandlingInvoiceLine(args: {
  receiptCreatedAt: Date | string;
  itemSku: string;
  itemName: string;
  quantityReceived: number;
  rates: ClientHandlingRates;
}): HandlingInvoiceLineDraft | null {
  const { receiptCreatedAt, itemSku, itemName, quantityReceived, rates } = args;
  const lineTotalCents = computeHandlingChargeCents(rates, quantityReceived);
  if (lineTotalCents <= 0) return null;

  const when = formatHandlingReceiptDate(receiptCreatedAt);
  const description = `Handling — inbound ${when} — ${itemSku} ${itemName} (${quantityReceived} pc${quantityReceived === 1 ? "" : "s"})`;

  return {
    kind: "fee",
    description,
    quantity: "1",
    unit: "flat",
    unitPriceCents: lineTotalCents,
    lineTotalCents,
    taxable: true,
  };
}