import Link from "next/link";
import { redirect } from "next/navigation";
import { InvoicesFilters } from "@/components/invoices/invoices-filters";
import { listInvoices } from "@/lib/actions/invoices";
import { canManageCommercial } from "@/lib/auth/permissions";
import { resolveInvoiceExportRange } from "@/lib/commercial/invoice-export-range";
import { formatCents } from "@/lib/commercial/money";
import { requireSession } from "@/lib/org/context";
import { getOrgTimeZone } from "@/lib/org/time-zone";
import { getEffectiveNow } from "@/lib/time/effective-now";
import { DataTable } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { SurfaceCard } from "@/components/ui/surface-card";
import { TwoLineCell } from "@/components/ui/two-line-cell";

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const session = await requireSession();
  if (!canManageCommercial(session.user)) redirect("/dashboard");

  const params = await searchParams;
  const exportRange = resolveInvoiceExportRange(
    params,
    await getEffectiveNow(),
    await getOrgTimeZone(session.user.orgId)
  );
  const rows = await listInvoices(session.user.orgId);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Invoices"
        description={
          <>
            Bill jobs after the work — create from a job detail page. Monthly
            warehouse storage is billed from{" "}
            <Link href="/dashboard/invoices/storage" className="lp-link-quiet">
              Storage billing
            </Link>
            .
          </>
        }
      />

      <section className="space-y-2">
        <h2 className="app-section-label">Bookkeeper export</h2>
        <p className="app-table-meta">
          CSV includes sent and paid invoices by issue date with their payments
          and refunds. Drafts are left out, and so are void invoices nobody
          paid. Does not change the list below.
        </p>
        <InvoicesFilters from={exportRange.from} to={exportRange.to} />
      </section>

      {rows.length === 0 ? (
        <p className="app-empty">No invoices yet.</p>
      ) : (
        <SurfaceCard>
          <DataTable
            columns={[
              {
                id: "number",
                header: "Number",
                headerClassName: "w-[9.5rem]",
                cellClassName: "app-table-meta font-mono whitespace-nowrap",
                render: (inv) => inv.invoiceNumber,
              },
              {
                id: "client",
                header: "Client",
                render: (inv) => (
                  <TwoLineCell
                    primary={inv.clientName ?? "—"}
                    secondary={
                      inv.issueDate ? String(inv.issueDate) : undefined
                    }
                  />
                ),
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
              subtitle: [inv.clientName, inv.issueDate ? String(inv.issueDate) : null]
                .filter(Boolean)
                .join(" · ") || undefined,
              footer: <StatusBadge status={inv.status} kind="invoice" />,
              href: `/dashboard/invoices/${inv.id}`,
            })}
          />
        </SurfaceCard>
      )}
    </div>
  );
}
