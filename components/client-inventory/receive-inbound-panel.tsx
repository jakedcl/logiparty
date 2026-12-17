"use client";

import { useState } from "react";
import { receiveClientInventory } from "@/lib/actions/client-inventory-receiving";
import type { ClientInventoryItem } from "@/lib/db/schema";
import { SkuInput } from "@/components/client-inventory/sku-input";
import { Button } from "@/components/ui/button";

function PhotoFileInput({
  index,
  required,
}: {
  index: number;
  required?: boolean;
}) {
  return (
    <label className="text-xs text-neutral-500 block">
      Photo {index}
      <input
        name={`photo${index}`}
        type="file"
        accept="image/*,application/pdf"
        required={required}
        className="mt-1 block w-full text-sm"
      />
    </label>
  );
}

export function ReceiveInboundPanel({
  clientCompanyId,
  items,
  preselectedItemId,
  open: controlledOpen,
  onOpenChange,
  showTrigger = true,
}: {
  clientCompanyId: string;
  items: ClientInventoryItem[];
  preselectedItemId?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  showTrigger?: boolean;
}) {
  const [internalOpen, setInternalOpen] = useState(Boolean(preselectedItemId));
  const open = controlledOpen ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;
  const [mode, setMode] = useState<"existing" | "new">(
    preselectedItemId ? "existing" : items.length === 0 ? "new" : "existing"
  );

  return (
    <div className="space-y-3">
      {showTrigger ? (
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="text-sm font-medium text-neutral-900 hover:underline underline-offset-2"
        >
          {open ? "Cancel receive" : "+ Receive shipment"}
        </button>
      ) : null}
      {open ? (
        <form
          action={receiveClientInventory}
          encType="multipart/form-data"
          className="grid gap-3 border-t border-neutral-200 pt-3 sm:grid-cols-2"
        >
          <input type="hidden" name="clientCompanyId" value={clientCompanyId} />

          <div className="sm:col-span-2 flex flex-wrap gap-4 text-sm">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                checked={mode === "existing"}
                onChange={() => setMode("existing")}
                disabled={items.length === 0}
              />
              Existing SKU
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                checked={mode === "new"}
                onChange={() => setMode("new")}
              />
              New SKU
            </label>
          </div>

          {mode === "existing" ? (
            <label className="text-xs text-neutral-500 sm:col-span-2">
              Item
              <select
                name="clientInventoryItemId"
                required
                defaultValue={preselectedItemId ?? ""}
                className="mt-1 w-full max-w-md border border-neutral-200 rounded px-2 py-1.5 text-sm bg-white"
              >
                <option value="" disabled>
                  Select item…
                </option>
                {items.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.sku} — {item.name} (on hand: {item.totalQuantity})
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <>
              <label className="text-xs text-neutral-500">
                SKU
                <SkuInput
                  name="newSku"
                  required
                  className="mt-1 w-full border border-neutral-200 rounded px-2 py-1.5 text-sm font-mono uppercase"
                />
              </label>
              <label className="text-xs text-neutral-500">
                Name
                <input
                  name="newName"
                  required
                  className="mt-1 w-full border border-neutral-200 rounded px-2 py-1.5 text-sm"
                />
              </label>
              <label className="text-xs text-neutral-500 sm:col-span-2">
                Description
                <input
                  name="newDescription"
                  placeholder="Optional"
                  className="mt-1 w-full border border-neutral-200 rounded px-2 py-1.5 text-sm"
                />
              </label>
            </>
          )}

          <label className="text-xs text-neutral-500">
            Pieces received
            <input
              name="quantityReceived"
              type="number"
              min={1}
              required
              defaultValue={1}
              className="mt-1 w-full border border-neutral-200 rounded px-2 py-1.5 text-sm tabular-nums"
            />
          </label>
          <label className="text-xs text-neutral-500">
            Carrier
            <input
              name="carrier"
              placeholder="Optional"
              className="mt-1 w-full border border-neutral-200 rounded px-2 py-1.5 text-sm"
            />
          </label>
          <label className="text-xs text-neutral-500 sm:col-span-2">
            Condition notes
            <input
              name="conditionNotes"
              placeholder="e.g. Good, carton intact"
              className="mt-1 w-full border border-neutral-200 rounded px-2 py-1.5 text-sm"
            />
          </label>
          <label className="text-xs text-neutral-500">
            Weight (lbs)
            <input
              name="weightLbs"
              type="number"
              min={0}
              step="0.01"
              placeholder="Optional"
              className="mt-1 w-full border border-neutral-200 rounded px-2 py-1.5 text-sm"
            />
          </label>

          <div className="sm:col-span-2 space-y-2">
            <p className="text-xs text-neutral-500">
              Photos (1–3, required) — label, damage, or overview of the shipment
            </p>
            <PhotoFileInput index={1} required />
            <PhotoFileInput index={2} />
            <PhotoFileInput index={3} />
          </div>

          <div className="sm:col-span-2">
            <Button type="submit" size="sm">
              Confirm receipt
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  );
}