"use client";

import { useRef, useState } from "react";
import {
  deleteClientInventoryItem,
  removeClientInventoryItemPhoto,
  setClientInventoryItemPhoto,
  updateClientInventoryItem,
  type ClientInventoryItemRow,
} from "@/lib/actions/client-inventory";
import {
  CatalogItemCell,
  catalogItemSecondary,
  LocationCell,
} from "@/components/client-inventory/catalog-item-cell";
import { ClientInventoryItemPhotoThumbnail } from "@/components/client-inventory/item-photo-thumbnail";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { UploadForm } from "@/components/ui/upload-form";
import {
  RowActionItem,
  RowActionsMenu,
} from "@/components/ui/row-actions-menu";
import { SurfaceCard } from "@/components/ui/surface-card";

function RowMenu({
  item,
  clientCompanyId,
  onEdit,
  onUploadPhoto,
}: {
  item: ClientInventoryItemRow;
  clientCompanyId: string;
  onEdit: () => void;
  onUploadPhoto: () => void;
}) {
  return (
    <RowActionsMenu>
      <RowActionItem onClick={onEdit}>Edit</RowActionItem>
      <RowActionItem onClick={onUploadPhoto}>
        {item.photoUrl ? "Replace photo" : "Upload photo"}
      </RowActionItem>
      {item.photoUrl ? (
        <form action={removeClientInventoryItemPhoto}>
          <input type="hidden" name="id" value={item.id} />
          <input type="hidden" name="clientCompanyId" value={clientCompanyId} />
          <RowActionItem type="submit">Remove photo</RowActionItem>
        </form>
      ) : null}
      <form action={deleteClientInventoryItem}>
        <input type="hidden" name="id" value={item.id} />
        <input type="hidden" name="clientCompanyId" value={clientCompanyId} />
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
  clientCompanyId,
  onCancel,
}: {
  item: ClientInventoryItemRow;
  clientCompanyId: string;
  onCancel: () => void;
}) {
  return (
    <form
      action={updateClientInventoryItem}
      className="flex flex-wrap items-end gap-2 border-b border-[var(--line)] bg-[var(--surface-hover,#fafbfc)] px-4 py-3"
    >
      <input type="hidden" name="id" value={item.id} />
      <input type="hidden" name="clientCompanyId" value={clientCompanyId} />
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

export function ClientInventoryItemsTable({
  items,
  clientCompanyId,
}: {
  items: ClientInventoryItemRow[];
  clientCompanyId: string;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [photoTargetId, setPhotoTargetId] = useState<string | null>(null);

  if (items.length === 0) {
    return (
      <p className="app-empty">
        No inventory for this client yet. Use Add item above when you need a new
        SKU.
      </p>
    );
  }

  const editingItem = editingId
    ? items.find((i) => i.id === editingId)
    : undefined;

  const triggerPhotoPick = (itemId: string) => {
    setPhotoTargetId(itemId);
    const input = photoInputRef.current;
    if (!input) return;
    // So picking the same file again after an error still counts as a change.
    input.value = "";
    input.click();
  };

  return (
    <SurfaceCard>
      <UploadForm action={setClientInventoryItemPhoto}>
        <input type="hidden" name="clientCompanyId" value={clientCompanyId} />
        <input
          type="hidden"
          name="id"
          value={photoTargetId ?? ""}
        />
        <input
          ref={photoInputRef}
          name="photo"
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(event) => {
            if (event.target.files?.length) event.target.form?.requestSubmit();
          }}
          tabIndex={-1}
        />
      </UploadForm>
      {editingItem ? (
        <EditItemForm
          item={editingItem}
          clientCompanyId={clientCompanyId}
          onCancel={() => setEditingId(null)}
        />
      ) : null}
      <DataTable
        columns={[
          {
            id: "photo",
            header: "Photo",
            headerClassName: "w-[3.25rem]",
            render: (item) => (
              <ClientInventoryItemPhotoThumbnail
                photoUrl={item.photoUrl}
                name={item.name}
              />
            ),
          },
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
              <RowMenu
                item={item}
                clientCompanyId={clientCompanyId}
                onEdit={() => setEditingId(item.id)}
                onUploadPhoto={() => triggerPhotoPick(item.id)}
              />
            ),
          },
        ]}
        rows={items}
        getRowKey={(item) => item.id}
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
            : catalogItemSecondary(item.sku, item.description),
          footer: (
            <RowMenu
              item={item}
              clientCompanyId={clientCompanyId}
              onEdit={() => setEditingId(item.id)}
              onUploadPhoto={() => triggerPhotoPick(item.id)}
            />
          ),
        })}
      />
    </SurfaceCard>
  );
}
