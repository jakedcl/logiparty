import { ChevronDown } from "lucide-react";
import { listClientInventoryItems } from "@/lib/actions/client-inventory";
import { listClientInventoryReceipts } from "@/lib/actions/client-inventory-receiving";
import { ClientInventoryReceiptsList } from "@/components/client-inventory/receipts-list";
import { listPortalInventoryRequests } from "@/lib/actions/inventory-requests";
import {
  PortalInventoryItemsTable,
  PortalInventoryRequestsList,
  PortalRequestNewItemLink,
} from "@/components/portal/inventory-requests";
import { PageHeader } from "@/components/ui/page-header";
import { getSessionClientCompany, requireSession } from "@/lib/org/context";
import { getOrgTimeZone } from "@/lib/org/time-zone";

export default async function PortalInventoryPage() {
  const session = await requireSession();
  const timeZone = await getOrgTimeZone(session.user.orgId);
  const company = await getSessionClientCompany(session);
  const items =
    company ?
      await listClientInventoryItems(session.user.orgId, company.id)
    : [];
  const receipts =
    company ?
      await listClientInventoryReceipts(session.user.orgId, company.id, 25)
    : [];
  const requests =
    company ?
      await listPortalInventoryRequests(session.user.orgId)
    : [];

  return (
    <div className="space-y-8" data-demo-tour="portal-inventory">
      <PageHeader
        title="Inventory"
        description={`Items stored with ${session.user.orgName} for ${company?.name ?? "your company"}. Request changes — the warehouse team reviews before the catalog updates.`}
        actions={
          company ? (
            <a href="/api/portal/inventory/export" className="lp-btn-quiet">
              Download CSV
            </a>
          ) : null
        }
      />

      {!company ? (
        <p className="app-empty">
          Your account is not linked to a client company yet.
        </p>
      ) : (
        <>
          <section className="space-y-3">
            <h2 className="lp-section-title">
              Your items
              <span className="lp-section-meta">({items.length})</span>
            </h2>
            <PortalInventoryItemsTable items={items} />
            <PortalRequestNewItemLink />
          </section>

          <section className="space-y-3">
            <h2 className="lp-section-title">Inbound receipts</h2>
            <p className="lp-page-sub">
              Shipments the warehouse logged when your inventory arrived.
            </p>
            <ClientInventoryReceiptsList
              timeZone={timeZone}
              receipts={receipts}
              showReceiver={false}
            />
          </section>

          <details className="group border-t border-[var(--line)] pt-4">
            <summary className="cursor-pointer list-none text-sm text-[var(--ink-2)] hover:text-[var(--ink)] select-none [&::-webkit-details-marker]:hidden">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <ChevronDown
                  className="h-3.5 w-3.5 shrink-0 text-[var(--ink-3)] transition-transform group-open:rotate-180"
                  strokeWidth={1.75}
                  aria-hidden
                />
                Your requests
                <span className="lp-section-meta">({requests.length})</span>
              </span>
            </summary>
            <div className="mt-3">
              <PortalInventoryRequestsList requests={requests} />
            </div>
          </details>
        </>
      )}
    </div>
  );
}
