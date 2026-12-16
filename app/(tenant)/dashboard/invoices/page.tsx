import Link from "next/link";
import { redirect } from "next/navigation";
import { InvoicesFilters } from "@/components/invoices/invoices-filters";
import { listInvoices } from "@/lib/actions/invoices";
import { canManageCommercial } from "@/lib/auth/permissions";
import { resolveInvoiceExportRange } from "@/lib/commercial/invoice-export-range";
import { formatCents } from "@/lib/commercial/money";
import { requireSession } from "@/lib/org/context";
import { StatusBadge } from "@/components/ui/status-badge";

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const session = await requireSession();
  if (!canManageCommercial(session.user)) redirect("/dashboard");

  const params = await searchParams;
  const exportRange = resolveInvoiceExportRange(params);
  const rows = await listInvoices(session.user.orgId);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold mb-1">Invoices</h1>
        <p className="text-sm text-neutral-500">
          Bill jobs after the work — create from a job detail page. Monthly
          warehouse storage is billed from{" "}
          <Link href="/dashboard/invoices/storage" className="lp-link-quiet">
            Storage billing
          </Link>
          .
        </p>
      </div>

      <section className="space-y-2 rounded-lg border border-[var(--border-subtle)] p-4">
        <h2 className="text-sm font-semibold">Bookkeeper export</h2>
        <p className="text-xs text-[var(--muted)]">
          CSV includes sent and paid invoices by issue date (draft and void
          excluded). Does not change the list below.
        </p>
        <InvoicesFilters from={exportRange.from} to={exportRange.to} />
      </section>

      {rows.length === 0 ? (
        <p className="text-sm text-neutral-500">No invoices yet.</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-neutral-500 border-b">
              <th className="text-left py-2">Number</th>
              <th className="text-left py-2">Client</th>
              <th className="text-left py-2">Status</th>
              <th className="text-right py-2">Total</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((inv) => (
              <tr key={inv.id} className="border-b border-[var(--border-subtle)]">
                <td className="py-2 font-mono text-xs">{inv.invoiceNumber}</td>
                <td className="py-2">{inv.clientName}</td>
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