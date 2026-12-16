export type ReturnCountInput = {
  quantityLoaded: number;
  quantityReturned: number;
  quantityMissing: number;
  quantityDamaged: number;
};

export type ReturnReconciliation = ReturnCountInput & {
  isFull: boolean;
  accounted: number;
  unaccounted: number;
};

export function parseReturnCount(raw: FormDataEntryValue | null, field: string): number {
  const n = Number.parseInt(String(raw ?? ""), 10);
  if (!Number.isFinite(n) || n < 0) {
    throw new Error(`${field} must be a non-negative whole number`);
  }
  return n;
}

/** Validates returned + missing + damaged ≤ quantity_loaded. */
export function reconcileReturnCounts(input: ReturnCountInput): ReturnReconciliation {
  const { quantityLoaded, quantityReturned, quantityMissing, quantityDamaged } =
    input;
  const accounted = quantityReturned + quantityMissing + quantityDamaged;
  if (accounted > quantityLoaded) {
    throw new Error(
      `Returned, missing, and damaged (${accounted}) cannot exceed loaded (${quantityLoaded})`
    );
  }
  if (quantityLoaded > 0 && accounted === 0) {
    throw new Error("Enter at least one returned, missing, or damaged unit");
  }
  return {
    ...input,
    accounted,
    unaccounted: quantityLoaded - accounted,
    isFull: quantityLoaded > 0 && accounted === quantityLoaded,
  };
}

export type DamageLossLineInput = {
  jobInventoryLineId: string;
  itemSku: string | null;
  itemName: string;
  quantityMissing: number;
  quantityDamaged: number;
};

export type DamageLossLineDraft = {
  jobInventoryLineId: string;
  kind: "damage_loss";
  quantity: string;
  description: string;
  unitPriceCents: 0;
  lineTotalCents: 0;
};

export function buildDamageLossInvoiceLine(
  input: DamageLossLineInput
): DamageLossLineDraft | null {
  const qty = input.quantityMissing + input.quantityDamaged;
  if (qty <= 0) return null;

  const skuPart = input.itemSku ? `${input.itemSku} — ` : "";
  const parts: string[] = [];
  if (input.quantityMissing > 0) {
    parts.push(`${input.quantityMissing} missing`);
  }
  if (input.quantityDamaged > 0) {
    parts.push(`${input.quantityDamaged} damaged`);
  }
  const description = `${skuPart}${input.itemName} (${parts.join(", ")})`;

  return {
    jobInventoryLineId: input.jobInventoryLineId,
    kind: "damage_loss",
    quantity: String(qty),
    description,
    unitPriceCents: 0,
    lineTotalCents: 0,
  };
}

export function buildDamageLossInvoiceLines(
  lines: DamageLossLineInput[]
): DamageLossLineDraft[] {
  const out: DamageLossLineDraft[] = [];
  for (const line of lines) {
    const draft = buildDamageLossInvoiceLine(line);
    if (draft) out.push(draft);
  }
  return out;
}