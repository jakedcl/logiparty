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
import { getSessionClientCompany, requireSession } from "@/lib/org/context";

export default async function PortalInventoryPage() {
  const session = await requireSession();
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
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Inventory</h1>
          <p className="text-sm text-neutral-500 mt-1">
            Items stored with {session.user.orgName} for{" "}
            {company?.name ?? "your company"}. Request changes — the warehouse
            team reviews before the catalog updates.
          </p>
        </div>
        {company ? (
          <a
            href="/api/portal/inventory/export"
            className="shrink-0 rounded-md border border-neutral-200 px-3 py-2 text-sm font-medium text-neutral-800 hover:bg-neutral-50"
          >
            Download CSV
          </a>
        ) : null}
      </div>

      {!company ? (
        <p className="text-sm text-neutral-500">
          Your account is not linked to a client company yet.
        </p>
      ) : (
        <>
          <section className="space-y-3">
            <h2 className="text-sm font-medium text-neutral-800">
              Your items
              <span className="ml-1.5 text-neutral-400 font-normal">
                ({items.length})
              </span>
            </h2>
            <PortalInventoryItemsTable items={items} />
            <PortalRequestNewItemLink />
          </section>

          <section className="space-y-3">
            <h2 className="text-sm font-medium text-neutral-800">
              Inbound receipts
            </h2>
            <p className="text-sm text-neutral-500">
              Shipments the warehouse logged when your inventory arrived.
            </p>
            <ClientInventoryReceiptsList
              receipts={receipts}
              showReceiver={false}
            />
          </section>

          <details className="group">
            <summary className="cursor-pointer list-none text-sm text-neutral-600 hover:text-neutral-900 select-none [&::-webkit-details-marker]:hidden">
              <span className="inline-flex items-center gap-1.5 font-medium text-neutral-800">
                <ChevronDown
                  className="h-3.5 w-3.5 shrink-0 text-neutral-400 transition-transform group-open:rotate-180"
                  strokeWidth={1.75}
                  aria-hidden
                />
                Your requests
                <span className="text-neutral-400 font-normal">
                  ({requests.length})
                </span>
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
