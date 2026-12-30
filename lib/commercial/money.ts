export function formatCents(cents: number, currency = "USD"): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
  }).format(cents / 100);
}

/**
 * Parse a user-entered dollar amount ("12", "$1,234.50", "-5.5") to integer
 * cents using exact decimal arithmetic (no floating point). More than two
 * decimals round half up on the third digit. Empty input is 0. Anything that
 * is not a plain decimal number (exponents, hex, "NaN", stray text) throws.
 */
export function parseDollarsToCents(raw: string): number {
  const value = raw.trim().replace(/[$,]/g, "");
  if (!value) return 0;
  const match = /^([+-]?)(\d*)(?:\.(\d*))?$/.exec(value);
  if (!match) throw new Error("Invalid amount");
  const [, sign, whole, fraction = ""] = match;
  if (whole === "" && fraction === "") throw new Error("Invalid amount");

  let cents = Number(whole || "0") * 100 + Number((fraction + "00").slice(0, 2));
  if (fraction.length > 2 && fraction.charCodeAt(2) >= 53 /* '5' */) cents += 1;
  if (!Number.isSafeInteger(cents)) throw new Error("Invalid amount");
  return sign === "-" ? -cents : cents;
}

export type LineForTotals = {
  lineTotalCents: number;
  taxable: boolean;
  kind: string;
};

/** `amount * part / whole`, half a cent rounded away from zero. Exact (BigInt). */
function prorate(amount: number, part: number, whole: number): number {
  const w = BigInt(whole);
  const share = (BigInt(Math.abs(amount)) * BigInt(part) * BigInt(2) + w) / (w * BigInt(2));
  return Math.sign(amount) * Number(share);
}

/**
 * Totals for a quote or an invoice; both use this, so they always agree.
 *
 * Discount lines (negative amounts) apply to the whole document, whatever their
 * own `taxable` flag says. Tax is charged on the taxable lines less their pro
 * rata share of the discounts: $10 off $100 taxable + $100 non-taxable takes $5
 * off the taxable part. Rounding happens on the sums, so line order never
 * matters. Tax is never negative.
 */
export function computeCommercialTotals(args: {
  lines: LineForTotals[];
  defaultTaxRateBps: number;
}): { subtotalCents: number; taxCents: number; totalCents: number } {
  let taxableCents = 0;
  let otherCents = 0;
  let discountCents = 0;
  for (const line of args.lines) {
    if (line.kind === "tax" || line.kind === "deposit") continue;
    if (line.kind === "discount") discountCents += line.lineTotalCents;
    else if (line.taxable) taxableCents += line.lineTotalCents;
    else otherCents += line.lineTotalCents;
  }

  let taxBaseCents = 0;
  if (taxableCents > 0) {
    // Non-taxable credits don't count, so the taxable share stays within 0-100%.
    const whole = taxableCents + Math.max(0, otherCents);
    taxBaseCents = Math.max(
      0,
      taxableCents + prorate(discountCents, taxableCents, whole)
    );
  }
  const taxCents = Math.round((taxBaseCents * args.defaultTaxRateBps) / 10000);
  const subtotalCents = taxableCents + otherCents + discountCents;
  return { subtotalCents, taxCents, totalCents: subtotalCents + taxCents };
}

export function lineTotalFromQtyPrice(
  quantity: number,
  unitPriceCents: number
): number {
  return Math.round(quantity * unitPriceCents);
}
