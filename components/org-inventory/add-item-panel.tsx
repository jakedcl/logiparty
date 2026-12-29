"use client";

import { useState } from "react";
import { SkuInput } from "@/components/client-inventory/sku-input";
import { createOrgInventoryItem } from "@/lib/actions/inventory";
import { Button } from "@/components/ui/button";

/** Caption left, + Add item right. Form opens below the row. */
export function AddOrgInventoryItemPanel({ caption }: { caption?: string }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        {caption ? (
          <p className="app-table-meta max-w-2xl pt-0.5">{caption}</p>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="shrink-0 text-sm font-medium text-[var(--ink)] hover:underline underline-offset-2"
        >
          {open ? "Cancel" : "+ Add item"}
        </button>
      </div>
      {open ? (
        <form
          action={createOrgInventoryItem}
          className="grid gap-2 border-t border-[var(--line)] pt-3 sm:grid-cols-2 lg:grid-cols-6 lg:items-end"
        >
          <label className="app-table-meta lg:col-span-1">
            SKU
            <SkuInput
              required
              className="lp-input mt-1 font-mono uppercase"
            />
          </label>
          <label className="app-table-meta lg:col-span-1">
            Name
            <input
              name="name"
              required
              placeholder="Name"
              className="lp-input mt-1"
            />
          </label>
          <label className="app-table-meta sm:col-span-2 lg:col-span-1">
            Description
            <input
              name="description"
              placeholder="Optional"
              className="lp-input mt-1"
            />
          </label>
          <label className="app-table-meta lg:col-span-1">
            Location
            <input
              name="warehouseLocation"
              placeholder="e.g. Rack B3"
              maxLength={120}
              className="lp-input mt-1"
            />
          </label>
          <label className="app-table-meta lg:col-span-1">
            Qty
            <input
              name="totalQuantity"
              type="number"
              min={0}
              required
              defaultValue={0}
              className="lp-input mt-1"
            />
          </label>
          <Button type="submit" size="sm" className="mt-5 h-[34px] lg:mt-0">
            Add
          </Button>
        </form>
      ) : null}
    </div>
  );
}
