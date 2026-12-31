import { formatCents } from "@/lib/commercial/money";
import type { InvoiceStatus } from "@/lib/db/schema";

/** The rules refused a change to an invoice. The message is safe to show. */
export class InvoiceRejectedError extends Error {}

/** Statuses an invoice can receive a payment in. Drafts and voids cannot. */
export const PAYABLE_STATUSES: readonly InvoiceStatus[] = [
  "sent",
  "partially_paid",
  "overdue",
];

export type PaymentCheck =
  | { ok: true; newPaidCents: number; newStatus: "paid" | "partially_paid" | "overdue" }
  | { ok: false; error: string };

/**
 * Pure rules for recording a payment against an invoice. The database write in
 * `applyInvoicePayment` enforces the same rules atomically; this produces the
 * result and readable errors.
 */
export function checkPayment(args: {
  status: InvoiceStatus;
  totalCents: number;
  amountPaidCents: number;
  amountCents: number;
}): PaymentCheck {
  const { status, totalCents, amountPaidCents, amountCents } = args;
  if (!Number.isInteger(amountCents) || amountCents <= 0) {
    return { ok: false, error: "Payment amount must be greater than zero" };
  }
  if (!PAYABLE_STATUSES.includes(status)) {
    return {
      ok: false,
      error: `Cannot record a payment on a ${status.replace("_", " ")} invoice`,
    };
  }
  const due = totalCents - amountPaidCents;
  if (amountCents > due) {
    return {
      ok: false,
      error: `Payment exceeds the balance due (${formatCents(due)} left)`,
    };
  }
  const newPaidCents = amountPaidCents + amountCents;
  return {
    ok: true,
    newPaidCents,
    // Part of a late invoice is still late.
    newStatus:
      newPaidCents >= totalCents
        ? "paid"
        : status === "overdue"
          ? "overdue"
          : "partially_paid",
  };
}
