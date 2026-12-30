"use client";

import { useState } from "react";
import {
  deleteOrgInventoryItem,
  updateOrgInventoryItem,
} from "@/lib/actions/inventory";
import type { InventoryItem } from "@/lib/db/schema";
import {
  CatalogItemCell,
  catalogItemSecondary,
  LocationCell,
} from "@/components/client-inventory/catalog-item-cell";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import {
  RowActionItem,
  RowActionsMenu,
} from "@/components/ui/row-actions-menu";
import { SurfaceCard } from "@/components/ui/surface-card";

function RowMenu({
  item,
  onEdit,
}: {
  item: InventoryItem;
  onEdit: () => void;
}) {
  return (
    <RowActionsMenu>
      <RowActionItem onClick={onEdit}>Edit</RowActionItem>
      <form action={deleteOrgInventoryItem}>
        <input type="hidden" name="id" value={item.id} />
        <RowActionItem
          type="submit"
          destructive
          confirmMessage={`Delete ${item.name}? This can’t be undone.`}
        >
          Delete
        </RowActionItem>
      </form>
    </RowActionsMenu>
  );
}

function EditItemForm({
  item,
  onCancel,
}: {
  item: InventoryItem;
  onCancel: () => void;
}) {
  return (
    <form
      action={updateOrgInventoryItem}
      className="flex flex-wrap items-end gap-2 border-b border-[var(--line)] bg-[var(--surface-hover,#fafbfc)] px-4 py-3"
    >
      <input type="hidden" name="id" value={item.id} />
      <input type="hidden" name="sku" value={item.sku} />
      <input type="hidden" name="name" value={item.name} />
      <p className="app-table-meta w-full font-medium">
        Editing {item.sku}
      </p>
      <label className="app-table-meta min-w-[10rem] flex-1">
        Description
        <input
          name="description"
          defaultValue={item.description ?? ""}
          placeholder="—"
          className="lp-input mt-1"
        />
      </label>
      <label className="app-table-meta min-w-[8rem]">
        Location
        <input
          name="warehouseLocation"
          defaultValue={item.warehouseLocation ?? ""}
          placeholder="Optional"
          maxLength={120}
          className="lp-input mt-1"
        />
      </label>
      <label className="app-table-meta w-[5.5rem]">
        Qty
        <input
          name="totalQuantity"
          type="number"
          min={0}
          required
          defaultValue={item.totalQuantity}
          className="lp-input mt-1 tabular-nums"
        />
      </label>
      <Button type="submit" size="sm" className="h-[34px]">
        Save
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-[34px]"
        onClick={onCancel}
      >
        Cancel
      </Button>
    </form>
  );
}

export function OrgInventoryItemsTable({ items }: { items: InventoryItem[] }) {
  const [editingId, setEditingId] = useState<string | null>(null);

  if (items.length === 0) {
    return (
      <p className="app-empty">
        No equipment yet. Use + Add item above when you need a new SKU.
      </p>
    );
  }

  const editingItem = editingId
    ? items.find((i) => i.id === editingId)
    : undefined;

  return (
    <SurfaceCard>
      {editingItem ? (
        <EditItemForm
          item={editingItem}
          onCancel={() => setEditingId(null)}
        />
      ) : null}
      <DataTable
        columns={[
          {
            id: "item",
            header: "Item",
            render: (item) => (
              <CatalogItemCell
                name={item.name}
                sku={item.sku}
                description={item.description}
              />
            ),
          },
          {
            id: "location",
            header: "Location",
            headerClassName: "w-[8rem]",
            cellClassName: "max-w-[10rem] truncate whitespace-nowrap",
            render: (item) => <LocationCell value={item.warehouseLocation} />,
          },
          {
            id: "qty",
            header: "Qty",
            headerClassName: "w-[5.5rem]",
            align: "right",
            cellClassName: "tabular-nums",
            render: (item) => item.totalQuantity,
          },
          {
            id: "actions",
            header: "",
            headerClassName: "w-[3.5rem]",
            align: "right",
            render: (item) => (
              <RowMenu item={item} onEdit={() => setEditingId(item.id)} />
            ),
          },
        ]}
        rows={items}
        getRowKey={(item) => item.id}
        mobileCard={(item) => ({
          topStart: (
            <span className="font-mono app-table-meta">{item.sku}</span>
          ),
          topEnd: (
            <span className="tabular-nums">×{item.totalQuantity}</span>
          ),
          title: item.name,
          subtitle: item.warehouseLocation?.trim()
            ? `${item.sku} · ${item.warehouseLocation.trim()}`
            : catalogItemSecondary(item.sku, item.description),
          footer: (
            <RowMenu item={item} onEdit={() => setEditingId(item.id)} />
          ),
        })}
      />
    </SurfaceCard>
  );
}
