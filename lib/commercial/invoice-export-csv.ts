/** Bookkeeper-friendly invoice + payment CSV (QuickBooks-style flat import). */

export type InvoiceExportInvoice = {
  invoiceNumber: string;
  clientName: string;
  issueDate: string;
  dueDate: string;
  sentDate: string;
  status: string;
  currency: string;
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  amountPaidCents: number;
};

export type InvoiceExportPayment = {
  invoiceNumber: string;
  clientName: string;
  issueDate: string;
  dueDate: string;
  sentDate: string;
  status: string;
  currency: string;
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  amountPaidCents: number;
  paymentDate: string;
  paymentAmountCents: number;
  paymentMethod: string;
};

const HEADERS = [
  "record_type",
  "invoice_number",
  "client_name",
  "issue_date",
  "due_date",
  "sent_date",
  "status",
  "currency",
  "subtotal",
  "tax",
  "total",
  "amount_paid",
  "balance_due",
  "payment_date",
  "payment_amount",
  "payment_method",
] as const;

export function centsToDecimal(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function csvEscape(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function balanceDueCents(inv: InvoiceExportInvoice): number {
  // A refund on a paid or void invoice doesn't leave the client owing it.
  if (inv.status === "paid" || inv.status === "void") return 0;
  return Math.max(0, inv.totalCents - inv.amountPaidCents);
}

function invoiceRowCells(inv: InvoiceExportInvoice): string[] {
  return [
    "invoice",
    inv.invoiceNumber,
    inv.clientName,
    inv.issueDate,
    inv.dueDate,
    inv.sentDate,
    inv.status,
    inv.currency,
    centsToDecimal(inv.subtotalCents),
    centsToDecimal(inv.taxCents),
    centsToDecimal(inv.totalCents),
    centsToDecimal(inv.amountPaidCents),
    centsToDecimal(balanceDueCents(inv)),
    "",
    "",
    "",
  ];
}

function paymentRowCells(p: InvoiceExportPayment): string[] {
  const inv: InvoiceExportInvoice = p;
  return [
    p.paymentAmountCents < 0 ? "refund" : "payment",
    p.invoiceNumber,
    p.clientName,
    p.issueDate,
    p.dueDate,
    p.sentDate,
    p.status,
    p.currency,
    centsToDecimal(p.subtotalCents),
    centsToDecimal(p.taxCents),
    centsToDecimal(p.totalCents),
    centsToDecimal(p.amountPaidCents),
    centsToDecimal(balanceDueCents(inv)),
    p.paymentDate,
    centsToDecimal(p.paymentAmountCents),
    p.paymentMethod,
  ];
}

export function buildInvoiceExportCsv(args: {
  invoices: InvoiceExportInvoice[];
  payments: InvoiceExportPayment[];
}): string {
  const lines: string[] = [HEADERS.join(",")];

  const paymentsByNumber = new Map<string, InvoiceExportPayment[]>();
  for (const p of args.payments) {
    const list = paymentsByNumber.get(p.invoiceNumber) ?? [];
    list.push(p);
    paymentsByNumber.set(p.invoiceNumber, list);
  }

  for (const inv of args.invoices) {
    lines.push(invoiceRowCells(inv).map(csvEscape).join(","));
    const pays = paymentsByNumber.get(inv.invoiceNumber) ?? [];
    for (const p of pays) {
      lines.push(paymentRowCells(p).map(csvEscape).join(","));
    }
  }

  return `${lines.join("\n")}\n`;
}