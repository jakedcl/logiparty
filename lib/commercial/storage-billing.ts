import { lineTotalFromQtyPrice } from "@/lib/commercial/money";
import type { CommercialLineKind, RateUnit } from "@/lib/db/schema";

/** Calendar month billed, format `YYYY-MM`. */
export function parseStorageBillingMonth(raw: string): string | null {
  const value = raw.trim();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return null;
  return value;
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

/** Human label for invoice lines, e.g. "January 2026". */
export function formatStorageBillingMonthLabel(month: string): string {
  const parsed = parseStorageBillingMonth(month);
  if (!parsed) return month;
  const [year, mm] = parsed.split("-");
  const idx = Number(mm) - 1;
  return `${MONTH_NAMES[idx] ?? mm} ${year}`;
}

export type ClientStorageRates = {
  monthlyFlatCents: number;
  monthlyPerUnitCents: number;
};

export function hasStorageRateConfigured(rates: ClientStorageRates): boolean {
  return rates.monthlyFlatCents > 0 || rates.monthlyPerUnitCents > 0;
}

/** Sum of stored units (client catalog `total_quantity`). */
export function computeStoredUnitCount(
  itemQuantities: readonly number[]
): number {
  return itemQuantities.reduce((sum, q) => sum + Math.max(0, q), 0);
}

export function computeStorageChargeCents(
  rates: ClientStorageRates,
  storedUnitCount: number
): number {
  let total = 0;
  if (rates.monthlyFlatCents > 0) {
    total += rates.monthlyFlatCents;
  }
  if (rates.monthlyPerUnitCents > 0 && storedUnitCount > 0) {
    total += lineTotalFromQtyPrice(
      storedUnitCount,
      rates.monthlyPerUnitCents
    );
  }
  return total;
}

export type StorageInvoiceLineDraft = {
  kind: CommercialLineKind;
  description: string;
  quantity: string;
  unit: RateUnit;
  unitPriceCents: number;
  lineTotalCents: number;
  taxable: boolean;
};

/**
 * Build `fee` invoice lines for a storage billing month. Returns an empty array
 * when the charge would be $0 (both rates zero, or per-unit rate with zero units).
 */
export function buildStorageInvoiceLines(args: {
  storageBillingMonth: string;
  rates: ClientStorageRates;
  storedUnitCount: number;
}): StorageInvoiceLineDraft[] {
  const { storageBillingMonth, rates, storedUnitCount } = args;
  const period = formatStorageBillingMonthLabel(storageBillingMonth);
  const lines: StorageInvoiceLineDraft[] = [];

  if (rates.monthlyFlatCents > 0) {
    lines.push({
      kind: "fee",
      description: `Storage — ${period} (monthly facility)`,
      quantity: "1",
      unit: "flat",
      unitPriceCents: rates.monthlyFlatCents,
      lineTotalCents: rates.monthlyFlatCents,
      taxable: true,
    });
  }

  if (rates.monthlyPerUnitCents > 0 && storedUnitCount > 0) {
    const lineTotalCents = lineTotalFromQtyPrice(
      storedUnitCount,
      rates.monthlyPerUnitCents
    );
    lines.push({
      kind: "fee",
      description: `Storage — ${period} (${storedUnitCount} stored units)`,
      quantity: String(storedUnitCount),
      unit: "each",
      unitPriceCents: rates.monthlyPerUnitCents,
      lineTotalCents,
      taxable: true,
    });
  }

  return lines;
}

/** First calendar day of the billed month (invoice issue date). */
export function storageBillingIssueDate(month: string): string {
  const parsed = parseStorageBillingMonth(month);
  if (!parsed) throw new Error("Invalid storage billing month");
  return `${parsed}-01`;
}