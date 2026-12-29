import Link from "next/link";
import { redirect } from "next/navigation";
import { listPortalQuotes } from "@/lib/actions/quotes";
import { requireSession } from "@/lib/org/context";
import { formatCents } from "@/lib/commercial/money";
import { DataTable } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { SurfaceCard } from "@/components/ui/surface-card";
import { TwoLineCell } from "@/components/ui/two-line-cell";

export default async function PortalQuotesPage() {
  const session = await requireSession();
  if (!session.user.isClient) redirect("/portal");

  const rows = await listPortalQuotes(session.user.orgId);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Quotes"
        description={`Review proposals from ${session.user.orgName}.`}
      />

      {rows.length === 0 ? (
        <p className="app-empty">No quotes yet.</p>
      ) : (
        <SurfaceCard>
          <DataTable
            columns={[
              {
                id: "number",
                header: "Number",
                headerClassName: "w-[7.5rem]",
                cellClassName: "app-table-meta font-mono",
                render: (q) => q.quoteNumber,
              },
              {
                id: "title",
                header: "Title",
                render: (q) => (
                  <Link
                    href={`/portal/quotes/${q.id}`}
                    className="hover:underline"
                  >
                    <TwoLineCell
                      primary={q.title}
                      secondary={formatCents(q.totalCents)}
                    />
                  </Link>
                ),
              },
              {
                id: "status",
                header: "Status",
                headerClassName: "w-[7rem]",
                render: (q) => <StatusBadge status={q.status} kind="quote" />,
              },
              {
                id: "open",
                header: "",
                headerClassName: "w-[4.5rem]",
                align: "right",
                render: (q) => (
                  <Link
                    href={`/portal/quotes/${q.id}`}
                    className="lp-link-quiet whitespace-nowrap"
                  >
                    View
                  </Link>
                ),
              },
            ]}
            rows={rows}
            getRowKey={(q) => q.id}
            rowHref={(q) => `/portal/quotes/${q.id}`}
            emptyMessage="No quotes yet."
            mobileCard={(q) => ({
              topStart: (
                <span className="app-table-meta font-mono">{q.quoteNumber}</span>
              ),
              topEnd: (
                <span className="tabular-nums">{formatCents(q.totalCents)}</span>
              ),
              title: q.title,
              footer: <StatusBadge status={q.status} kind="quote" />,
              href: `/portal/quotes/${q.id}`,
            })}
          />
        </SurfaceCard>
      )}
    </div>
  );
}
