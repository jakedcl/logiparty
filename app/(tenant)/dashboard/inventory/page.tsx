import Link from "next/link";
import { redirect } from "next/navigation";
import { ClientInventoryHubToolbar } from "@/components/client-inventory/inventory-hub-toolbar";
import { ClientInventoryReceiptsList } from "@/components/client-inventory/receipts-list";
import { ClientCompanyTitleSelect } from "@/components/client-inventory/client-company-title-select";
import { ClientInventoryItemsTable } from "@/components/client-inventory/items-table";
import { ClientInventoryTitleRow } from "@/components/client-inventory/pending-requests-chrome";
import { AddFleetVehiclePanel } from "@/components/fleet/add-vehicle-panel";
import { FleetVehiclesTable } from "@/components/fleet/vehicles-table";
import { ImportInventoryCsvPanel } from "@/components/inventory/import-csv-panel";
import { AddOrgInventoryItemPanel } from "@/components/org-inventory/add-item-panel";
import { OrgInventoryItemsTable } from "@/components/org-inventory/items-table";
import { PageHeader } from "@/components/ui/page-header";
import {
  listClientCompaniesForOrg,
  listClientInventoryItems,
} from "@/lib/actions/client-inventory";
import { listClientInventoryReceipts } from "@/lib/actions/client-inventory-receiving";
import { listFleetVehicles } from "@/lib/actions/fleet";
import { listOrgInventoryItems } from "@/lib/actions/inventory";
import { listPendingInventoryRequests } from "@/lib/actions/inventory-requests";
import {
  canManageClientInventory,
  canManageCommercial,
  canManageFleet,
  canManageOrgInventory,
  canViewFleet,
} from "@/lib/auth/permissions";
import {
  inventoryHref,
  parseInventoryTab,
  resolveCompanyIdParam,
  type InventoryTab,
} from "@/lib/inventory/hub";
import { northlineSandboxMode } from "@/lib/northline-sandbox/sandbox-mode";
import { getSessionStaffTags, requireSession } from "@/lib/org/context";
import { getOrgTimeZone } from "@/lib/org/time-zone";

export default async function InventoryHubPage({
  searchParams,
}: {
  searchParams: Promise<{
    tab?: string;
    companyId?: string;
    clientId?: string;
    client?: string;
    itemInUse?: string;
  }>;
}) {
  const session = await requireSession();
  const timeZone = await getOrgTimeZone(session.user.orgId);
  const tags = await getSessionStaffTags(session);
  const showClient = canManageClientInventory(session.user, tags);
  const showEquipment = canManageOrgInventory(session.user, tags);
  const showFleet = canViewFleet(session.user);
  const canEditFleet = canManageFleet(session.user);
  const canBillHandling = canManageCommercial(session.user);

  const allowed: InventoryTab[] = [];
  if (showClient) allowed.push("client");
  if (showEquipment) allowed.push("equipment");
  if (showFleet) allowed.push("fleet");
  if (allowed.length === 0) redirect("/dashboard");

  const params = await searchParams;
  const tab = parseInventoryTab(params.tab, allowed);
  const companyParam = resolveCompanyIdParam(params);

  let companies: Awaited<ReturnType<typeof listClientCompaniesForOrg>> = [];
  let selectedId = "";
  let clientItems: Awaited<ReturnType<typeof listClientInventoryItems>> = [];
  let clientReceipts: Awaited<ReturnType<typeof listClientInventoryReceipts>> =
    [];
  let pending: Awaited<ReturnType<typeof listPendingInventoryRequests>> = [];
  let equipmentItems: Awaited<ReturnType<typeof listOrgInventoryItems>> = [];
  let vehicles: Awaited<ReturnType<typeof listFleetVehicles>> = [];

  if (tab === "client") {
    companies = await listClientCompaniesForOrg(session.user.orgId);
    const requestedId =
      companyParam && companies.some((c) => c.id === companyParam)
        ? companyParam
        : "";
    // Default to first client so the table is the main event immediately.
    // Public demo opens Summit Brands so catalog and receiving photos are on screen.
    if (!requestedId && companies.length > 0) {
      const preferred =
        northlineSandboxMode() === "public"
          ? (companies.find((c) => c.name === "Summit Brands") ?? companies[0])
          : companies[0];
      redirect(
        inventoryHref({ tab: "client", companyId: preferred.id })
      );
    }
    selectedId = requestedId;
    if (selectedId) {
      const [items, scopedPending, receipts] = await Promise.all([
        listClientInventoryItems(session.user.orgId, selectedId),
        listPendingInventoryRequests(session.user.orgId, selectedId),
        listClientInventoryReceipts(session.user.orgId, selectedId, 25),
      ]);
      clientItems = items;
      pending = scopedPending;
      clientReceipts = receipts;
    }
  } else if (tab === "equipment") {
    equipmentItems = await listOrgInventoryItems(session.user.orgId);
  } else {
    vehicles = await listFleetVehicles(session.user.orgId);
  }

  const header =
    tab === "client"
      ? {
          title: "Client",
          description: "Client-owned assets stored at your sites.",
        }
      : tab === "equipment"
        ? {
            title: "Equipment",
            description:
              "Gear your company owns (dollies, machines, general stock).",
          }
        : {
            title: "Fleet",
            description:
              "Box trucks, vans, and other vehicles assigned to jobs.",
          };

  return (
    <div className="space-y-8">
      <PageHeader title={header.title} description={header.description} />

      {params.itemInUse ? (
        <p role="alert" className="text-sm font-bold text-[var(--danger)]">
          That item wasn’t deleted. It’s on a job or a receipt, so its record
          has to stay.
        </p>
      ) : null}

      {tab === "client" ? (
        <div className="space-y-5">
          {companies.length === 0 ? (
            <p className="app-empty">
              Add a{" "}
              <Link href="/dashboard/clients" className="app-link">
                client company
              </Link>{" "}
              first.
            </p>
          ) : selectedId ? (
            <>
              <ClientInventoryTitleRow
                title={
                  <ClientCompanyTitleSelect
                    companies={companies}
                    selectedId={selectedId}
                  />
                }
                requests={pending}
              />

              <div className="space-y-3" data-demo-tour="client-racks">
                <ClientInventoryHubToolbar
                  clientCompanyId={selectedId}
                  caption={`${clientItems.length} item${clientItems.length === 1 ? "" : "s"}`}
                  items={clientItems}
                />
                <ClientInventoryItemsTable
                  items={clientItems}
                  clientCompanyId={selectedId}
                />
                <section className="space-y-2 pt-2">
                  <h3 className="app-section-label">
                    Recent receipts
                    <span className="lp-section-meta">
                      {clientReceipts.length}
                    </span>
                  </h3>
                  <ClientInventoryReceiptsList
                    timeZone={timeZone}
                    receipts={clientReceipts}
                    orgId={session.user.orgId}
                    canBillHandling={canBillHandling}
                  />
                </section>
              </div>
            </>
          ) : null}
        </div>
      ) : null}

      {tab === "equipment" ? (
        <div className="space-y-3">
          <AddOrgInventoryItemPanel
            caption={`${equipmentItems.length} item${equipmentItems.length === 1 ? "" : "s"}`}
          />
          <ImportInventoryCsvPanel catalog="org" />
          <OrgInventoryItemsTable items={equipmentItems} />
        </div>
      ) : null}

      {tab === "fleet" ? (
        <div className="space-y-3" data-demo-tour="fleet-list">
          <AddFleetVehiclePanel
            caption={`${vehicles.length} vehicle${vehicles.length === 1 ? "" : "s"}`}
            canAdd={canEditFleet}
          />
          <FleetVehiclesTable vehicles={vehicles} canEdit={canEditFleet} />
        </div>
      ) : null}
    </div>
  );
}
