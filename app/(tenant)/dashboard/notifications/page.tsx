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
import { getSessionStaffTags, requireSession } from "@/lib/org/context";
import { getOrgTimeZone } from "@/lib/org/time-zone";

export default async function NotificationsPage() {
  const session = await requireSession();
  const timeZone = await getOrgTimeZone(session.user.orgId);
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
          timeZone={timeZone}
          items={items}
          showActions={showActions}
          canManager={canManager}
          canInventory={canInventory}
        />
      </section>

      {rejected.length > 0 ? (
        <details className="group border-t border-[var(--line)] pt-6">
          <summary className="cursor-pointer list-none select-none [&::-webkit-details-marker]:hidden">
            <span className="lp-section-title inline-flex items-center gap-1.5">
              <span className="text-[var(--ink-3)] group-open:hidden" aria-hidden>
                +
              </span>
              <span
                className="hidden text-[var(--ink-3)] group-open:inline"
                aria-hidden
              >
                −
              </span>
              Rejected
              <span className="lp-section-meta">({rejected.length})</span>
            </span>
          </summary>
          <div className="mt-3">
            <NotificationsInboxTable
          timeZone={timeZone}
              items={rejected}
              emptyMessage="No rejected items."
              showActions={false}
              canManager={canManager}
              canInventory={canInventory}
              rowHref={(item) => item.href}
            />
          </div>
        </details>
      ) : null}
    </div>
  );
}
