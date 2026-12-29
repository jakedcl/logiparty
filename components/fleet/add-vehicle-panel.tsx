"use client";

import { useState } from "react";
import { createFleetVehicle } from "@/lib/actions/fleet";
import { Button } from "@/components/ui/button";

/** Caption left, + Add vehicle right (managers only). Form opens below the row. */
export function AddFleetVehiclePanel({
  caption,
  canAdd = true,
}: {
  caption?: string;
  canAdd?: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        {caption ? (
          <p className="app-table-meta max-w-2xl pt-0.5">{caption}</p>
        ) : (
          <span />
        )}
        {canAdd ? (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="shrink-0 text-sm font-medium text-[var(--ink)] hover:underline underline-offset-2"
          >
            {open ? "Cancel" : "+ Add vehicle"}
          </button>
        ) : null}
      </div>
      {canAdd && open ? (
        <form
          action={createFleetVehicle}
          className="grid gap-2 border-t border-[var(--line)] pt-3 sm:grid-cols-2 lg:grid-cols-6 lg:items-end"
        >
          <label className="app-table-meta sm:col-span-1 lg:col-span-2">
            Name
            <input
              name="name"
              required
              placeholder="e.g. Box Truck 12"
              className="lp-input mt-1"
            />
          </label>
          <label className="app-table-meta lg:col-span-1">
            Plate
            <input
              name="plate"
              placeholder="Optional"
              className="lp-input mt-1 font-mono"
            />
          </label>
          <label className="app-table-meta sm:col-span-2 lg:col-span-2">
            Description
            <input
              name="description"
              placeholder="Optional"
              className="lp-input mt-1"
            />
          </label>
          <div className="mt-5 flex h-[34px] items-center gap-3 lg:mt-0 lg:justify-end">
            <label className="flex items-center gap-1.5 text-sm text-[var(--ink-2)]">
              <input
                type="checkbox"
                name="isActive"
                defaultChecked
                className="rounded"
              />
              Active
            </label>
            <Button type="submit" size="sm" className="h-[34px]">
              Add
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
