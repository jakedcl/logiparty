import Link from "next/link";
import { redirect } from "next/navigation";
import { InvoicesFilters } from "@/components/invoices/invoices-filters";
import { listInvoices } from "@/lib/actions/invoices";
import { canManageCommercial } from "@/lib/auth/permissions";
import { resolveInvoiceExportRange } from "@/lib/commercial/invoice-export-range";
import { formatCents } from "@/lib/commercial/money";
import { requireSession } from "@/lib/org/context";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { SurfaceCard } from "@/components/ui/surface-card";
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
        <SurfaceCard>
          <DataTable
            columns={[
              {
                id: "number",
                header: "Number",
                headerClassName: "w-[7rem]",
                cellClassName: "font-mono text-xs",
                render: (inv) => inv.invoiceNumber,
              },
              {
                id: "client",
                header: "Client",
                render: (inv) => inv.clientName,
              },
              {
                id: "status",
                header: "Status",
                headerClassName: "w-[6.5rem]",
                render: (inv) => (
                  <StatusBadge status={inv.status} kind="invoice" />
                ),
              },
              {
                id: "total",
                header: "Total",
                headerClassName: "w-[6rem]",
                align: "right",
                cellClassName: "tabular-nums font-medium",
                render: (inv) => formatCents(inv.totalCents),
              },
              {
                id: "open",
                header: "",
                headerClassName: "w-[4rem]",
                align: "right",
                render: (inv) => (
                  <Link
                    href={`/dashboard/invoices/${inv.id}`}
                    className="lp-link-quiet"
                  >
                    Open
                  </Link>
                ),
              },
            ]}
            rows={rows}
            getRowKey={(inv) => inv.id}
            rowHref={(inv) => `/dashboard/invoices/${inv.id}`}
            mobileCard={(inv) => ({
              topEnd: (
                <span className="tabular-nums text-xs font-medium">
                  {formatCents(inv.totalCents)}
                </span>
              ),
              title: inv.invoiceNumber,
              subtitle: inv.clientName ?? undefined,
              footer: <StatusBadge status={inv.status} kind="invoice" />,
              href: `/dashboard/invoices/${inv.id}`,
            })}
          />
        </SurfaceCard>
      )}
    </div>
  );
}