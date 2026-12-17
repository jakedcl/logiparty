import Link from "next/link";
import { redirect } from "next/navigation";
import {
  listNotifications,
  listRejectedItems,
} from "@/lib/actions/notifications";
import {
  canManageClientInventory,
  canManageJobs,
  canViewMyJobs,
} from "@/lib/auth/permissions";
import { NotificationsInboxTable } from "@/components/notifications/notifications-inbox-table";
import { PageHeader } from "@/components/ui/page-header";
import { formatJobDateTime, formatScannableWhen } from "@/lib/format/date";
import { AttentionKindBadge } from "@/components/ui/attention-kind-badge";
import { DataTable } from "@/components/ui/data-table";
import { SurfaceCard } from "@/components/ui/surface-card";
import { TwoLineCell } from "@/components/ui/two-line-cell";
import { getSessionStaffTags, requireSession } from "@/lib/org/context";

export default async function NotificationsPage() {
  const session = await requireSession();
  const tags = await getSessionStaffTags(session);
  const canManager = canManageJobs(session.user);
  const canStaff = canViewMyJobs(session.user);
  const canInventory = canManageClientInventory(session.user, tags);
  if (!canManager && !canStaff && !canInventory) redirect("/dashboard");

  const items = await listNotifications(session.user.orgId);
  const rejected =
    canManager || canInventory
      ? await listRejectedItems(session.user.orgId).catch(() => [])
      : [];
  const showActions = canManager || canInventory;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Notifications"
        description={
          ([
            canManager ? "draft job requests" : null,
            canManager ? "client notes" : null,
            canInventory ? "inventory change requests" : null,
            canStaff ? "your assignments" : null,
          ]
            .filter(Boolean)
            .join(", ")
            .replace(/^./, (c) => c.toUpperCase()) || "Inbox") + "."
        }
      />

      <section className="space-y-3">
        <h2 className="lp-section-title">
          Inbox
          <span className="lp-section-meta">({items.length})</span>
        </h2>

        <NotificationsInboxTable
          items={items}
          showActions={showActions}
          canManager={canManager}
          canInventory={canInventory}
        />
      </section>

      {rejected.length > 0 ? (
        <details className="group border-t border-[var(--border)] pt-6">
          <summary className="cursor-pointer list-none select-none [&::-webkit-details-marker]:hidden">
            <span className="lp-section-title inline-flex items-center gap-1.5">
              <span className="text-[var(--faint)] group-open:hidden" aria-hidden>
                +
              </span>
              <span
                className="hidden text-[var(--faint)] group-open:inline"
                aria-hidden
              >
                −
              </span>
              Rejected
              <span className="lp-section-meta">({rejected.length})</span>
            </span>
          </summary>
          <div className="mt-3">
            <SurfaceCard>
              <DataTable
                columns={[
                  {
                    id: "type",
                    header: "Type",
                    headerClassName: "w-[7.5rem]",
                    render: (item) => (
                      <AttentionKindBadge kind={item.kind} />
                    ),
                  },
                  {
                    id: "item",
                    header: "Item",
                    render: (item) => (
                      <TwoLineCell primary={item.title} secondary={item.detail} />
                    ),
                  },
                  {
                    id: "when",
                    header: "When",
                    headerClassName: "w-[8.5rem]",
                    align: "right",
                    cellClassName:
                      "text-xs text-[var(--ink-2)] whitespace-nowrap tabular-nums",
                    render: (item) => (
                      <time
                        dateTime={item.createdAt.toISOString()}
                        title={formatJobDateTime(item.createdAt)}
                      >
                        {formatScannableWhen(item.createdAt)}
                      </time>
                    ),
                  },
                  {
                    id: "view",
                    header: "",
                    headerClassName: "w-[4rem]",
                    align: "right",
                    render: (item) => (
                      <Link
                        href={item.href}
                        className="text-xs text-neutral-400 hover:text-neutral-700"
                      >
                        View →
                      </Link>
                    ),
                  },
                ]}
                rows={rejected}
                getRowKey={(item) => item.id}
                rowHref={(item) => item.href}
              />
            </SurfaceCard>
          </div>
        </details>
      ) : null}
    </div>
  );
}