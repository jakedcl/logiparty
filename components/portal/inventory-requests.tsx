"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  requestInventoryAdd,
  requestInventoryQtyChange,
  requestInventoryRemove,
} from "@/lib/actions/inventory-requests";
import type { ClientInventoryItemRow } from "@/lib/actions/client-inventory";
import type { ClientInventoryItem } from "@/lib/db/schema";
import { ClientInventoryItemPhotoThumbnail } from "@/components/client-inventory/item-photo-thumbnail";
import { RowActionsMenu } from "@/components/ui/row-actions-menu";
import { StatusBadge } from "@/components/ui/status-badge";
import { DataTable } from "@/components/ui/data-table";
import { SurfaceCard } from "@/components/ui/surface-card";
import { TwoLineCell } from "@/components/ui/two-line-cell";

function typeLabel(type: string): string {
  switch (type) {
    case "add":
      return "Add item";
    case "qty_change":
      return "Qty change";
    case "remove":
      return "Remove";
    default:
      return type;
  }
}

function ItemActionsMenu({ itemId }: { itemId: string }) {
  return (
    <RowActionsMenu menuClassName="lp-popover min-w-[11rem] py-1">
      <Link
        href={`/portal/inventory/requests/new?type=qty_change&itemId=${itemId}`}
        role="menuitem"
        className="lp-menu-item"
      >
        Change quantity
      </Link>
      <Link
        href={`/portal/inventory/requests/new?type=remove&itemId=${itemId}`}
        role="menuitem"
        className="lp-menu-item lp-menu-item-danger"
      >
        Remove from storage
      </Link>
    </RowActionsMenu>
  );
}

export function PortalInventoryItemsTable({
  items,
}: {
  items: ClientInventoryItemRow[];
}) {
  if (items.length === 0) {
    return (
      <p className="app-empty">
        No inventory listed yet. Use + Request new item below if you need
        something added.
      </p>
    );
  }

  return (
    <SurfaceCard>
      <DataTable
        columns={[
          {
            id: "photo",
            header: "Photo",
            headerClassName: "w-[3.5rem]",
            render: (item) => (
              <ClientInventoryItemPhotoThumbnail
                photoUrl={item.photoUrl}
                name={item.name}
              />
            ),
          },
          {
            id: "sku",
            header: "SKU",
            cellClassName: "app-table-meta font-mono whitespace-nowrap",
            render: (item) => item.sku,
          },
          {
            id: "name",
            header: "Name",
            render: (item) => (
              <TwoLineCell
                primary={item.name}
                secondary={
                  item.description?.trim() ? item.description : undefined
                }
              />
            ),
          },
          {
            id: "location",
            header: "Location",
            headerClassName: "w-[7rem]",
            cellClassName: "app-table-meta",
            render: (item) =>
              item.warehouseLocation?.trim() ? item.warehouseLocation : "—",
          },
          {
            id: "qty",
            header: "Qty",
            headerClassName: "w-[4.5rem]",
            align: "right",
            cellClassName: "tabular-nums",
            render: (item) => item.totalQuantity,
          },
          {
            id: "actions",
            header: "",
            headerClassName: "w-[3.5rem]",
            align: "right",
            render: (item) => <ItemActionsMenu itemId={item.id} />,
          },
        ]}
        rows={items}
        getRowKey={(item) => item.id}
        emptyMessage="No inventory listed yet."
        mobileCard={(item) => ({
          topStart: (
            <ClientInventoryItemPhotoThumbnail
              photoUrl={item.photoUrl}
              name={item.name}
            />
          ),
          topEnd: (
            <span className="tabular-nums">×{item.totalQuantity}</span>
          ),
          title: item.name,
          subtitle: item.warehouseLocation?.trim()
            ? `${item.sku} · ${item.warehouseLocation.trim()}`
            : item.sku,
          footer: <ItemActionsMenu itemId={item.id} />,
        })}
      />
    </SurfaceCard>
  );
}

export function PortalRequestNewItemLink() {
  return (
    <div className="border-t border-[var(--line)] pt-4">
      <Link
        href="/portal/inventory/requests/new?type=add"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--ink-2)] hover:text-[var(--ink)]"
      >
        <span className="text-[var(--ink-3)]" aria-hidden>
          +
        </span>
        Request new item
      </Link>
    </div>
  );
}

const fieldClass = "lp-input mt-1";
const labelClass = "app-label";
const readonlyClass =
  "mt-1 text-sm text-[var(--ink)] border border-transparent rounded-md px-0 py-1";

export function PortalInventoryRequestForm({
  type,
  item,
}: {
  type: "add" | "qty_change" | "remove";
  item?: Pick<
    ClientInventoryItem,
    "id" | "sku" | "name" | "totalQuantity" | "description"
  > | null;
}) {
  if (type === "add") {
    return (
      <form action={requestInventoryAdd} className="space-y-5 max-w-lg">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={labelClass}>
            SKU
            <input
              name="sku"
              required
              placeholder="RB-NEW-01"
              className={`${fieldClass} font-mono`}
            />
          </label>
          <label className={labelClass}>
            Quantity
            <input
              name="quantity"
              type="number"
              min={0}
              required
              defaultValue={1}
              className={fieldClass}
            />
          </label>
        </div>
        <label className={labelClass}>
          Name
          <input
            name="name"
            required
            placeholder="Item name"
            className={fieldClass}
          />
        </label>
        <label className={labelClass}>
          Description
          <input
            name="description"
            placeholder="Optional"
            className={fieldClass}
          />
        </label>
        <label className={labelClass}>
          Reason
          <textarea
            name="reason"
            required
            rows={3}
            placeholder="Why add this item?"
            className={fieldClass}
          />
        </label>
        <FormActions />
      </form>
    );
  }

  if (!item) {
    return (
      <p className="app-empty">
        Item not found.{" "}
        <Link href="/portal/inventory" className="underline">
          Back to inventory
        </Link>
      </p>
    );
  }

  if (type === "qty_change") {
    return (
      <form action={requestInventoryQtyChange} className="space-y-5 max-w-lg">
        <input type="hidden" name="itemId" value={item.id} />
        <ItemReadonlyFields item={item} />
        <label className={labelClass}>
          New quantity
          <input
            name="quantity"
            type="number"
            min={0}
            required
            defaultValue={item.totalQuantity}
            className={fieldClass}
          />
        </label>
        <label className={labelClass}>
          Reason
          <textarea
            name="reason"
            required
            rows={3}
            placeholder="Why change the quantity?"
            className={fieldClass}
          />
        </label>
        <FormActions />
      </form>
    );
  }

  return (
    <form action={requestInventoryRemove} className="space-y-5 max-w-lg">
      <input type="hidden" name="itemId" value={item.id} />
      <ItemReadonlyFields item={item} />
      <p className="text-sm text-[var(--ink-2)] rounded-md border border-amber-200 bg-amber-50 px-3 py-2">
        This asks the warehouse to remove{" "}
        <span className="font-medium text-[var(--ink)]">{item.name}</span> from
        storage. Nothing changes until they approve.
      </p>
      <label className={labelClass}>
        Reason
        <textarea
          name="reason"
          required
          rows={3}
          placeholder="Why remove this item?"
          className={fieldClass}
        />
      </label>
      <FormActions submitLabel="Submit remove request" danger />
    </form>
  );
}

function ItemReadonlyFields({
  item,
}: {
  item: Pick<
    ClientInventoryItem,
    "sku" | "name" | "totalQuantity" | "description"
  >;
}) {
  return (
    <div className="space-y-3 rounded-md border border-[var(--line)] bg-[var(--lp-panel-fill)] px-4 py-3">
      <div>
        <p className={labelClass}>Name</p>
        <p className={readonlyClass}>{item.name}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <p className={labelClass}>SKU</p>
          <p className={`${readonlyClass} font-mono text-xs`}>{item.sku}</p>
        </div>
        <div>
          <p className={labelClass}>Current quantity</p>
          <p className={`${readonlyClass} tabular-nums`}>
            {item.totalQuantity}
          </p>
        </div>
      </div>
      {item.description ? (
        <div>
          <p className={labelClass}>Description</p>
          <p className={`${readonlyClass} text-[var(--ink-2)]`}>
            {item.description}
          </p>
        </div>
      ) : null}
    </div>
  );
}

function FormActions({
  submitLabel = "Submit request",
  danger = false,
}: {
  submitLabel?: string;
  danger?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 pt-1">
      <Button type="submit" variant={danger ? "destructive" : "default"}>
        {submitLabel}
      </Button>
      <Link
        href="/portal/inventory"
        className="text-sm text-[var(--ink-2)] hover:text-[var(--ink)]"
      >
        Cancel
      </Link>
    </div>
  );
}

export function PortalInventoryRequestsList({
  requests,
}: {
  requests: {
    id: string;
    type: string;
    status: string;
    reason: string;
    proposedSku: string | null;
    proposedName: string | null;
    proposedQuantity: number | null;
    itemSku: string | null;
    itemName: string | null;
    reviewNote: string | null;
    createdAt: Date;
  }[];
}) {
  if (requests.length === 0) {
    return <p className="app-empty">No requests yet.</p>;
  }

  return (
    <SurfaceCard>
      <DataTable
        columns={[
          {
            id: "type",
            header: "Type",
            headerClassName: "w-[7rem]",
            cellClassName: "app-table-meta whitespace-nowrap",
            render: (req) => typeLabel(req.type),
          },
          {
            id: "item",
            header: "Item",
            render: (req) => {
              const label =
                req.itemName ??
                req.proposedName ??
                req.itemSku ??
                req.proposedSku ??
                "Item";
              const sku = req.itemSku ?? req.proposedSku;
              const qty =
                req.type !== "remove" && req.proposedQuantity != null
                  ? `Qty → ${req.proposedQuantity}`
                  : undefined;
              const secondary = [sku, qty].filter(Boolean).join(" · ") || undefined;
              return <TwoLineCell primary={label} secondary={secondary} />;
            },
          },
          {
            id: "reason",
            header: "Reason",
            render: (req) => (
              <>
                <p className="line-clamp-2 text-[var(--ink-2)]">{req.reason}</p>
                {req.reviewNote ? (
                  <p className="app-table-meta mt-1">Note: {req.reviewNote}</p>
                ) : null}
              </>
            ),
          },
          {
            id: "status",
            header: "Status",
            headerClassName: "w-[6.5rem]",
            render: (req) => <StatusBadge status={req.status} kind="request" />,
          },
        ]}
        rows={requests}
        getRowKey={(req) => req.id}
        emptyMessage="No requests yet."
        mobileCard={(req) => {
          const label =
            req.itemName ??
            req.proposedName ??
            req.itemSku ??
            req.proposedSku ??
            "Item";
          const sku = req.itemSku ?? req.proposedSku;
          return {
            topStart: (
              <span className="app-table-meta">{typeLabel(req.type)}</span>
            ),
            title: label,
            subtitle: [sku, req.reason].filter(Boolean).join(" · "),
            footer: <StatusBadge status={req.status} kind="request" />,
          };
        }}
      />
    </SurfaceCard>
  );
}
