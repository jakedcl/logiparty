import { addDaysToDateKey, dateKeyIn } from "@/lib/time/zone";

export const INVOICE_EXPORT_DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isInvoiceExportDateKey(value: string): boolean {
  return (
    INVOICE_EXPORT_DATE_KEY_RE.test(value) &&
    !Number.isNaN(Date.parse(`${value}T00:00:00Z`))
  );
}

/** Default issue-date window for bookkeeper export only (not the invoices list). */
export function defaultInvoiceExportRange(
  now: Date,
  timeZone: string
): { from: string; to: string } {
  const to = dateKeyIn(now, timeZone);
  return { from: addDaysToDateKey(to, -90), to };
}

/**
 * Reads optional `from` / `to` query values for export prefill.
 * Invalid values are ignored (never passed to the database).
 */
export function resolveInvoiceExportRange(
  params: {
    from?: string;
    to?: string;
  },
  now: Date,
  timeZone: string
): { from: string; to: string } {
  const defaults = defaultInvoiceExportRange(now, timeZone);
  const from =
    params.from && isInvoiceExportDateKey(params.from)
      ? params.from
      : defaults.from;
  const to =
    params.to && isInvoiceExportDateKey(params.to) ? params.to : defaults.to;
  return { from, to };
}