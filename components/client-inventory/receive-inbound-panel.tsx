"use client";

import { useState } from "react";
import { receiveClientInventory } from "@/lib/actions/client-inventory-receiving";
import type { ClientInventoryItem } from "@/lib/db/schema";
import { SkuInput } from "@/components/client-inventory/sku-input";
import { UploadForm } from "@/components/ui/upload-form";
import { Button } from "@/components/ui/button";

function PhotoFileInput({
  index,
  required,
}: {
  index: number;
  required?: boolean;
}) {
  return (
    <label className="app-table-meta block">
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
          className="text-sm font-medium text-[var(--ink)] hover:underline underline-offset-2"
        >
          {open ? "Cancel receive" : "+ Receive shipment"}
        </button>
      ) : null}
      {open ? (
        <UploadForm
          action={receiveClientInventory}
          className="grid gap-3 border-t border-[var(--line)] pt-3 sm:grid-cols-2"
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
            <label className="app-table-meta sm:col-span-2">
              Item
              <select
                name="clientInventoryItemId"
                required
                defaultValue={preselectedItemId ?? ""}
                className="lp-input mt-1 max-w-md"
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
              <label className="app-table-meta">
                SKU
                <SkuInput
                  name="newSku"
                  required
                  className="lp-input mt-1 font-mono uppercase"
                />
              </label>
              <label className="app-table-meta">
                Name
                <input
                  name="newName"
                  required
                  className="lp-input mt-1"
                />
              </label>
              <label className="app-table-meta sm:col-span-2">
                Description
                <input
                  name="newDescription"
                  placeholder="Optional"
                  className="lp-input mt-1"
                />
              </label>
            </>
          )}

          <label className="app-table-meta">
            Pieces received
            <input
              name="quantityReceived"
              type="number"
              min={1}
              required
              defaultValue={1}
              className="lp-input mt-1 tabular-nums"
            />
          </label>
          <label className="app-table-meta">
            Carrier
            <input
              name="carrier"
              placeholder="Optional"
              className="lp-input mt-1"
            />
          </label>
          <label className="app-table-meta sm:col-span-2">
            Condition notes
            <input
              name="conditionNotes"
              placeholder="e.g. Good, carton intact"
              className="lp-input mt-1"
            />
          </label>
          <label className="app-table-meta">
            Weight (lbs)
            <input
              name="weightLbs"
              type="number"
              min={0}
              step="0.01"
              placeholder="Optional"
              className="lp-input mt-1"
            />
          </label>

          <div className="sm:col-span-2 space-y-2">
            <p className="app-table-meta">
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
        </UploadForm>
      ) : null}
    </div>
  );
}