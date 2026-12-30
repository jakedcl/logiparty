import { redirect } from "next/navigation";
import { listPortalInvoices } from "@/lib/actions/invoices";
import { PAYABLE_STATUSES } from "@/lib/commercial/payments";
import { formatCents } from "@/lib/commercial/money";
import type { Invoice } from "@/lib/db/schema";
import { requireSession } from "@/lib/org/context";
import { DataTable } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { SurfaceCard } from "@/components/ui/surface-card";
import { TwoLineCell } from "@/components/ui/two-line-cell";

function canPayOnline(inv: Invoice): boolean {
  return Boolean(inv.stripePaymentLinkUrl) && PAYABLE_STATUSES.includes(inv.status);
}

export default async function PortalInvoicesPage() {
  const session = await requireSession();
  if (!session.user.isClient) redirect("/portal");

  const rows = await listPortalInvoices(session.user.orgId);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Invoices"
        description={`Bills from ${session.user.orgName}.`}
      />

      {rows.length === 0 ? (
        <p className="app-empty">No invoices yet.</p>
      ) : (
        <SurfaceCard>
          <DataTable
            columns={[
              {
                id: "number",
                header: "Number",
                render: (inv) => (
                  <TwoLineCell
                    primary={inv.invoiceNumber}
                    primaryClassName="font-mono"
                  />
                ),
              },
              {
                id: "total",
                header: "Total",
                headerClassName: "w-[6.5rem]",
                align: "right",
                cellClassName: "tabular-nums font-medium",
                render: (inv) => formatCents(inv.totalCents),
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
                id: "pay",
                header: "",
                headerClassName: "w-[5.5rem]",
                align: "right",
                render: (inv) =>
                  canPayOnline(inv) ? (
                    <a
                      href={inv.stripePaymentLinkUrl!}
                      className="lp-link-quiet"
                      target="_blank"
                      rel="noreferrer"
                    >
                      Pay now
                    </a>
                  ) : null,
              },
            ]}
            rows={rows}
            getRowKey={(inv) => inv.id}
            emptyMessage="No invoices yet."
            mobileCard={(inv) => ({
              topEnd: (
                <span className="tabular-nums">
                  {formatCents(inv.totalCents)}
                </span>
              ),
              title: inv.invoiceNumber,
              footer: (
                <>
                  <StatusBadge status={inv.status} kind="invoice" />
                  {canPayOnline(inv) ? (
                    <a
                      href={inv.stripePaymentLinkUrl!}
                      className="lp-link-quiet"
                      target="_blank"
                      rel="noreferrer"
                    >
                      Pay now
                    </a>
                  ) : null}
                </>
              ),
            })}
          />
        </SurfaceCard>
      )}
    </div>
  );
}
