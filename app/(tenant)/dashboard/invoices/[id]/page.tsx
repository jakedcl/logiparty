import { notFound, redirect } from "next/navigation";
import {
  addInvoiceLine,
  getInvoiceDetail,
  getInvoicePdfUrl,
  recordManualPayment,
  recordRefund,
  removeInvoiceLine,
  sendInvoice,
  voidInvoice,
} from "@/lib/actions/invoices";
import {
  addLaborFromActualHoursToDraftInvoice,
  getJobActualHoursLaborSummary,
} from "@/lib/actions/crew-hours-billing";
import { canManageCommercial } from "@/lib/auth/permissions";
import { formatCents } from "@/lib/commercial/money";
import { PAYABLE_STATUSES } from "@/lib/commercial/payments";
import { isStripeConfigured } from "@/lib/stripe";
import { requireSession } from "@/lib/org/context";
import { getOrgTimeZone } from "@/lib/org/time-zone";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { ConfirmSubmitButton } from "@/components/ui/confirm-submit-button";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { dateKeyIn } from "@/lib/time/zone";

const field = "w-full border rounded-md px-3 py-2 text-sm";

type Props = { params: Promise<{ id: string }> };

export default async function InvoiceDetailPage({ params }: Props) {
  const { id } = await params;
  const session = await requireSession();
  if (!canManageCommercial(session.user)) redirect("/dashboard");
  const orgId = session.user.orgId;
  const timeZone = await getOrgTimeZone(orgId);

  const { invoice, lines, payments } = await getInvoiceDetail(orgId, id);
  if (!invoice) notFound();

  const pdfUrl = await getInvoicePdfUrl(orgId, id).catch(() => null);
  const draft = invoice.status === "draft";
  const payable = PAYABLE_STATUSES.includes(invoice.status);
  // An online payment can land after the invoice was settled or voided.
  const refundCents =
    invoice.amountPaidCents -
    (invoice.status === "void" ? 0 : invoice.totalCents);
  const voidable = invoice.status !== "void" && invoice.amountPaidCents === 0;
  const laborSummary =
    draft && invoice.jobId
      ? await getJobActualHoursLaborSummary(orgId, invoice.jobId)
      : null;

  return (
    <div className="space-y-8">
      <p className="app-table-meta font-mono">{invoice.invoiceNumber}</p>
      <PageHeader
        title="Invoice"
        actions={<StatusBadge status={invoice.status} kind="invoice" />}
      />

      <div className="flex flex-wrap gap-2">
        {draft && (
          <ActionForm action={sendInvoice.bind(null, orgId, id)}>
            <Button type="submit">Send invoice</Button>
          </ActionForm>
        )}
        {pdfUrl && (
          <a href={pdfUrl} className="lp-link-quiet text-sm" target="_blank" rel="noreferrer">
            PDF
          </a>
        )}
        {payable && invoice.stripePaymentLinkUrl && (
          <a
            href={invoice.stripePaymentLinkUrl}
            className="lp-link-quiet text-sm"
            target="_blank"
            rel="noreferrer"
          >
            Payment link
          </a>
        )}
        {!isStripeConfigured() && payable && (
          <span className="app-table-meta">
            Online pay not configured — record payment manually.
          </span>
        )}
      </div>

      <table className="w-full text-sm">
        <tbody>
          {lines.map((line) => (
            <tr key={line.id} className="border-b">
              <td className="py-2">{line.description}</td>
              <td className="py-2 text-right tabular-nums">
                {formatCents(line.lineTotalCents)}
              </td>
              {draft && (
                <td className="w-20 py-2 text-right">
                  <ActionForm
                    action={removeInvoiceLine.bind(null, orgId, id, line.id)}
                  >
                    <button
                      type="submit"
                      className="lp-link-quiet"
                      aria-label={`Remove ${line.description}`}
                    >
                      Remove
                    </button>
                  </ActionForm>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="space-y-1 text-right text-sm tabular-nums">
        <p>
          Subtotal {formatCents(invoice.subtotalCents)} · Tax{" "}
          {formatCents(invoice.taxCents)}
        </p>
        <p className="font-medium">
          Total {formatCents(invoice.totalCents)} · Paid{" "}
          {formatCents(invoice.amountPaidCents)}
        </p>
      </div>
      {invoice.amountPaidCents > 0 && refundCents > 0 && (
        <p role="alert" className="text-sm text-right text-red-600">
          {formatCents(refundCents)} more was collected than this invoice was
          owed. Give it back to the client, then record the refund below.
        </p>
      )}

      {draft && laborSummary && laborSummary.suggestedLineCount > 0 && invoice.jobId ? (
        <form action={addLaborFromActualHoursToDraftInvoice} className="max-w-md">
          <input type="hidden" name="jobId" value={invoice.jobId} />
          <input type="hidden" name="invoiceId" value={id} />
          <Button type="submit" variant="secondary" size="sm">
            Add labor from actual hours ({laborSummary.suggestedLineCount} line
            {laborSummary.suggestedLineCount === 1 ? "" : "s"},{" "}
            {laborSummary.totalHours} hrs total)
          </Button>
        </form>
      ) : null}

      {draft && (
        <div className="grid max-w-3xl gap-4 sm:grid-cols-2">
          <details className="lp-collapse">
            <summary className="cursor-pointer text-sm font-medium">
              + Damage / loss / adjustment
            </summary>
            <ActionForm
              action={addInvoiceLine.bind(null, orgId, id)}
              className="mt-3 space-y-2"
            >
              <input type="hidden" name="kind" value="damage_loss" />
              <input
                name="description"
                required
                aria-label="Description"
                placeholder="Description"
                className={field}
              />
              <input
                name="quantity"
                type="number"
                min="0"
                step="any"
                defaultValue="1"
                aria-label="Quantity"
                className={field}
              />
              <input
                name="unitPrice"
                required
                inputMode="decimal"
                aria-label="Amount ($)"
                placeholder="Amount ($)"
                className={field}
              />
              <Button type="submit">Add line</Button>
            </ActionForm>
          </details>
          <details className="lp-collapse">
            <summary className="cursor-pointer text-sm font-medium">
              + Discount
            </summary>
            <ActionForm
              action={addInvoiceLine.bind(null, orgId, id)}
              className="mt-3 space-y-2"
            >
              <input type="hidden" name="kind" value="discount" />
              <input
                name="description"
                required
                aria-label="Description"
                defaultValue="Discount"
                className={field}
              />
              <input
                name="unitPrice"
                required
                inputMode="decimal"
                aria-label="Amount off ($)"
                placeholder="Amount off ($)"
                className={field}
              />
              <p className="app-table-meta">Taken off before tax.</p>
              <Button type="submit">Add discount</Button>
            </ActionForm>
          </details>
        </div>
      )}

      {payable && (
        <ActionForm
          action={recordManualPayment.bind(null, orgId, id)}
          className="max-w-sm space-y-2"
        >
          <label className="block text-sm">
            Record payment ($)
            <input
              name="amount"
              required
              inputMode="decimal"
              defaultValue={(
                (invoice.totalCents - invoice.amountPaidCents) /
                100
              ).toFixed(2)}
              className={`mt-1 ${field}`}
            />
          </label>
          <Button type="submit" variant="secondary">
            Record payment
          </Button>
        </ActionForm>
      )}

      {payments.length > 0 && (
        <section className="max-w-md space-y-2">
          <h2 className="app-section-label">Payments and refunds</h2>
          <ul className="text-sm">
            {payments.map((payment) => (
              <li
                key={payment.id}
                className="flex justify-between gap-4 border-b py-2"
              >
                <span>
                  {payment.amountCents < 0
                    ? "Refund"
                    : payment.method === "stripe"
                      ? "Online payment"
                      : "Payment"}{" "}
                  <span className="app-table-meta">
                    {dateKeyIn(payment.paidAt, timeZone)}
                  </span>
                </span>
                <span className="tabular-nums">
                  {formatCents(payment.amountCents)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {invoice.amountPaidCents > 0 && (
        <details className="lp-collapse max-w-md">
          <summary className="cursor-pointer text-sm font-medium">
            Record a refund
          </summary>
          <ActionForm
            action={recordRefund.bind(null, orgId, id)}
            className="mt-3 space-y-3"
          >
            <p className="app-table-meta">
              This only keeps the record. Give the money back first, in Stripe
              or however the client paid.
            </p>
            <input
              type="hidden"
              name="paidCents"
              value={invoice.amountPaidCents}
            />
            <label className="block text-sm">
              Amount refunded ($)
              <input
                name="amount"
                required
                inputMode="decimal"
                defaultValue={
                  refundCents > 0 ? (refundCents / 100).toFixed(2) : ""
                }
                className={`mt-1 ${field}`}
              />
            </label>
            {invoice.status === "paid" && (
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  name="stillOwed"
                  value="1"
                  className="mt-1"
                />
                <span>
                  The client still owes this amount, for example after a
                  bounced check
                </span>
              </label>
            )}
            <Button type="submit" variant="secondary">
              Record refund
            </Button>
          </ActionForm>
        </details>
      )}

      {voidable && (
        <ActionForm action={voidInvoice.bind(null, orgId, id)}>
          <ConfirmSubmitButton
            variant="destructive"
            size="sm"
            message={
              invoice.sentAt
                ? `Void invoice ${invoice.invoiceNumber}? The client gets an email saying they don’t need to pay it. This can’t be undone.`
                : `Void invoice ${invoice.invoiceNumber}? This can’t be undone.`
            }
          >
            Void invoice
          </ConfirmSubmitButton>
        </ActionForm>
      )}
      {!voidable && invoice.status !== "void" && (
        <p className="app-table-meta">
          To void this invoice, refund the full amount paid first.
        </p>
      )}
    </div>
  );
}
