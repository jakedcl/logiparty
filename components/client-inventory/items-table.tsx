"use client";

import { useRef, useState } from "react";
import {
  deleteClientInventoryItem,
  removeClientInventoryItemPhoto,
  setClientInventoryItemPhoto,
  updateClientInventoryItem,
  type ClientInventoryItemRow,
} from "@/lib/actions/client-inventory";
import { ClientInventoryItemPhotoThumbnail } from "@/components/client-inventory/item-photo-thumbnail";
import { Button } from "@/components/ui/button";
import {
  RowActionItem,
  RowActionsMenu,
} from "@/components/ui/row-actions-menu";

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
        <RowActionItem type="submit" destructive>
          Delete
        </RowActionItem>
      </form>
    </RowActionsMenu>
  );
}

function ItemRow({
  item,
  clientCompanyId,
}: {
  item: ClientInventoryItemRow;
  clientCompanyId: string;
}) {
  const [editing, setEditing] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const photoFormRef = useRef<HTMLFormElement>(null);

  const triggerPhotoPick = () => {
    photoInputRef.current?.click();
  };

  const onPhotoSelected = () => {
    if (photoInputRef.current?.files?.length) {
      photoFormRef.current?.requestSubmit();
    }
  };

  if (editing) {
    return (
      <tr className="align-middle bg-neutral-50/60">
        <td className="py-2 px-3">
          <ClientInventoryItemPhotoThumbnail
            photoUrl={item.photoUrl}
            name={item.name}
          />
        </td>
        <td className="py-2 px-3 font-mono text-xs text-neutral-700 whitespace-nowrap">
          {item.sku}
        </td>
        <td colSpan={3} className="py-2 px-3">
          <form
            action={updateClientInventoryItem}
            className="flex flex-wrap items-end gap-2"
          >
            <input type="hidden" name="id" value={item.id} />
            <input type="hidden" name="clientCompanyId" value={clientCompanyId} />
            <input type="hidden" name="sku" value={item.sku} />
            <input type="hidden" name="name" value={item.name} />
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
              onClick={() => setEditing(false)}
            >
              Cancel
            </Button>
          </form>
        </td>
        <td className="py-2 px-3" />
      </tr>
    );
  }

  return (
    <tr className="align-middle">
      <td className="py-2 px-3">
        <form action={setClientInventoryItemPhoto} ref={photoFormRef} className="sr-only">
          <input type="hidden" name="id" value={item.id} />
          <input type="hidden" name="clientCompanyId" value={clientCompanyId} />
          <input
            ref={photoInputRef}
            name="photo"
            type="file"
            accept="image/*"
            onChange={onPhotoSelected}
            tabIndex={-1}
          />
        </form>
        <ClientInventoryItemPhotoThumbnail
          photoUrl={item.photoUrl}
          name={item.name}
        />
      </td>
      <td className="py-2 px-3 font-mono text-xs text-neutral-700 whitespace-nowrap">
        {item.sku}
      </td>
      <td className="py-2 px-3 text-neutral-900">{item.name}</td>
      <td className="py-2 px-3 text-neutral-600">
        {item.description?.trim() ? item.description : "—"}
      </td>
      <td className="py-2 px-3 text-neutral-600 max-w-[10rem] truncate whitespace-nowrap">
        {item.warehouseLocation?.trim() ? item.warehouseLocation : "—"}
      </td>
      <td className="py-2 px-3 tabular-nums text-neutral-800">
        {item.totalQuantity}
      </td>
      <td className="py-2 px-3 text-right">
        <RowMenu
          item={item}
          clientCompanyId={clientCompanyId}
          onEdit={() => setEditing(true)}
          onUploadPhoto={triggerPhotoPick}
        />
      </td>
    </tr>
  );
}

export function ClientInventoryItemsTable({
  items,
  clientCompanyId,
}: {
  items: ClientInventoryItemRow[];
  clientCompanyId: string;
}) {
  if (items.length === 0) {
    return (
      <p className="text-sm text-neutral-500 py-4">
        No inventory for this client yet. Use + Add item above when you need a
        new SKU.
      </p>
    );
  }

  return (
    <div className="lp-table-wrap">
      <table className="lp-table min-w-[640px]">
        <thead>
          <tr>
            <th className="py-2 px-3 font-medium w-[3.25rem]">Photo</th>
            <th className="py-2 px-3 font-medium w-[7.5rem]">SKU</th>
            <th className="py-2 px-3 font-medium w-[10rem]">Name</th>
            <th className="py-2 px-3 font-medium">Description</th>
            <th className="py-2 px-3 font-medium w-[8rem]">Location</th>
            <th className="py-2 px-3 font-medium w-[5.5rem]">Qty</th>
            <th className="py-2 px-3 font-medium w-[3.5rem] text-right" />
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <ItemRow
              key={item.id}
              item={item}
              clientCompanyId={clientCompanyId}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}