import Link from "next/link";
import { redirect } from "next/navigation";
import { createQuote, listQuotes } from "@/lib/actions/quotes";
import { listJobClientCompanies } from "@/lib/actions/jobs";
import { canManageCommercial } from "@/lib/auth/permissions";
import { requireSession } from "@/lib/org/context";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { SurfaceCard } from "@/components/ui/surface-card";
import { TwoLineCell } from "@/components/ui/two-line-cell";

export default async function QuotesPage() {
  const session = await requireSession();
  if (!canManageCommercial(session.user)) redirect("/dashboard");

  const orgId = session.user.orgId;
  const [rows, clients] = await Promise.all([
    listQuotes(orgId),
    listJobClientCompanies(orgId),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold mb-1">Quotes</h1>
        <p className="text-sm text-neutral-500">
          Proposals for clients — send for portal approval, then convert to
          jobs.
        </p>
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-neutral-500 py-4">
          No quotes yet. Create one below or set up rate cards in Settings →
          Pricing.
        </p>
      ) : (
        <SurfaceCard>
          <DataTable
            columns={[
              {
                id: "number",
                header: "Number",
                headerClassName: "w-[7rem]",
                cellClassName: "font-mono text-xs",
                render: (q) => q.quoteNumber,
              },
              {
                id: "title",
                header: "Title",
                render: (q) => (
                  <TwoLineCell
                    primary={q.title}
                    secondary={q.clientName ?? "—"}
                  />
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
                headerClassName: "w-[4rem]",
                align: "right",
                render: (q) => (
                  <Link
                    href={`/dashboard/quotes/${q.id}`}
                    className="lp-link-quiet"
                  >
                    Open
                  </Link>
                ),
              },
            ]}
            rows={rows}
            getRowKey={(q) => q.id}
            rowHref={(q) => `/dashboard/quotes/${q.id}`}
            mobileCard={(q) => ({
              title: q.title,
              subtitle: q.clientName ?? undefined,
              footer: <StatusBadge status={q.status} kind="quote" />,
              href: `/dashboard/quotes/${q.id}`,
            })}
          />
        </SurfaceCard>
      )}

      <details className="lp-collapse">
        <summary className="cursor-pointer text-sm font-medium">
          + New quote
        </summary>
        <form
          action={createQuote.bind(null, orgId)}
          className="mt-4 space-y-3 max-w-md"
        >
          <label className="block text-sm">
            Title
            <input
              name="title"
              required
              className="mt-1 w-full border rounded-md px-3 py-2 text-sm"
              placeholder="Event or project name"
            />
          </label>
          <label className="block text-sm">
            Client company
            <select
              name="clientCompanyId"
              required
              className="mt-1 w-full border rounded-md px-3 py-2 text-sm"
            >
              <option value="">Select…</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <Button type="submit">Create draft</Button>
        </form>
      </details>
    </div>
  );
}