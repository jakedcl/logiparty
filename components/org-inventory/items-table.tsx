"use client";

import { useState } from "react";
import {
  deleteOrgInventoryItem,
  updateOrgInventoryItem,
} from "@/lib/actions/inventory";
import type { InventoryItem } from "@/lib/db/schema";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import {
  RowActionItem,
  RowActionsMenu,
} from "@/components/ui/row-actions-menu";
import { SurfaceCard } from "@/components/ui/surface-card";
import { TwoLineCell } from "@/components/ui/two-line-cell";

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
        <RowActionItem type="submit" destructive>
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
      className="flex flex-wrap items-end gap-2 border-b border-[var(--line)] bg-neutral-50/60 px-4 py-3"
    >
      <input type="hidden" name="id" value={item.id} />
      <input type="hidden" name="sku" value={item.sku} />
      <input type="hidden" name="name" value={item.name} />
      <p className="w-full text-xs font-medium text-neutral-500">
        Editing {item.sku}
      </p>
      <label className="text-xs text-neutral-500 min-w-[10rem] flex-1">
        Description
        <input
          name="description"
          defaultValue={item.description ?? ""}
          placeholder="—"
          className="mt-1 w-full border border-neutral-200 rounded px-2 py-1.5 text-sm bg-white"
        />
      </label>
      <label className="text-xs text-neutral-500 min-w-[8rem]">
        Location
        <input
          name="warehouseLocation"
          defaultValue={item.warehouseLocation ?? ""}
          placeholder="Optional"
          maxLength={120}
          className="mt-1 w-full border border-neutral-200 rounded px-2 py-1.5 text-sm bg-white"
        />
      </label>
      <label className="text-xs text-neutral-500 w-[5.5rem]">
        Qty
        <input
          name="totalQuantity"
          type="number"
          min={0}
          required
          defaultValue={item.totalQuantity}
          className="mt-1 w-full border border-neutral-200 rounded px-2 py-1.5 text-sm tabular-nums bg-white"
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
      <p className="text-sm text-neutral-500 py-4">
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
            id: "sku",
            header: "SKU",
            headerClassName: "w-[7.5rem]",
            cellClassName: "font-mono text-xs text-neutral-700 whitespace-nowrap",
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
            headerClassName: "w-[8rem]",
            render: (item) =>
              item.warehouseLocation?.trim() ? item.warehouseLocation : "—",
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
            <span className="font-mono text-[11px] text-neutral-500">
              {item.sku}
            </span>
          ),
          topEnd: (
            <span className="tabular-nums text-xs">×{item.totalQuantity}</span>
          ),
          title: item.name,
          subtitle: item.warehouseLocation?.trim() || item.description || "—",
        })}
      />
    </SurfaceCard>
  );
}