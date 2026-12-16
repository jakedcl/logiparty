import Link from "next/link";
import { redirect } from "next/navigation";
import { InvoicesFilters } from "@/components/invoices/invoices-filters";
import { listInvoices } from "@/lib/actions/invoices";
import { canManageCommercial } from "@/lib/auth/permissions";
import { formatCents } from "@/lib/commercial/money";
import { requireSession } from "@/lib/org/context";
import { dateKeyIn } from "@/lib/time/zone";
import { StatusBadge } from "@/components/ui/status-badge";

function defaultRange(): { from: string; to: string } {
  const to = dateKeyIn(new Date());
  const d = new Date();
  d.setDate(d.getDate() - 90);
  const from = dateKeyIn(d);
  return { from, to };
}

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const session = await requireSession();
  if (!canManageCommercial(session.user)) redirect("/dashboard");

  const params = await searchParams;
  const defaults = defaultRange();
  const from = params.from ?? defaults.from;
  const to = params.to ?? defaults.to;

  const rows = await listInvoices(session.user.orgId, { from, to });
  const visible = rows.filter(
    (inv) => inv.status !== "draft" && inv.status !== "void"
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold mb-1">Invoices</h1>
        <p className="text-sm text-neutral-500">
          Bill jobs after the work — create from a job detail page. Export uses
          issue dates in the range below (sent and paid invoices only).
        </p>
      </div>

      <InvoicesFilters from={from} to={to} />

      {visible.length === 0 ? (
        <p className="text-sm text-neutral-500">
          No sent or paid invoices with an issue date in this range.
        </p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-neutral-500 border-b">
              <th className="text-left py-2">Number</th>
              <th className="text-left py-2">Client</th>
              <th className="text-left py-2">Issue</th>
              <th className="text-left py-2">Status</th>
              <th className="text-right py-2">Total</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {visible.map((inv) => (
              <tr
                key={inv.id}
                className="border-b border-[var(--border-subtle)]"
              >
                <td className="py-2 font-mono text-xs">{inv.invoiceNumber}</td>
                <td className="py-2">{inv.clientName}</td>
                <td className="py-2 text-[var(--muted)]">{inv.issueDate}</td>
                <td className="py-2">
                  <StatusBadge status={inv.status} kind="invoice" />
                </td>
                <td className="py-2 text-right">
                  {formatCents(inv.totalCents)}
                </td>
                <td className="py-2 text-right">
                  <Link
                    href={`/dashboard/invoices/${inv.id}`}
                    className="lp-link-quiet"
                  >
                    Open
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}