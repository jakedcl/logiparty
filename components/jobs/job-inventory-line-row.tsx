"use client";

import { Button } from "@/components/ui/button";
import { ViewEdit } from "@/components/ui/view-edit";
import {
  updateJobInventoryLine,
  updateQuantityLoaded,
} from "@/lib/actions/job-inventory";

export type JobInventoryLineRowData = {
  id: string;
  itemSku: string | null;
  itemName: string;
  itemType: string;
  quantityAssigned: number;
  quantityLoaded: number;
};

/** Assigned / loaded qty with the existing view-edit save flow. */
export function JobInventoryLineRow({
  jobId,
  line,
  readOnly = false,
}: {
  jobId: string;
  line: JobInventoryLineRowData;
  readOnly?: boolean;
}) {
  const quantities = (
    <span className="inline-flex items-baseline gap-1 whitespace-nowrap tabular-nums text-[13.5px] text-[var(--ink)]">
      <span>{line.quantityAssigned}</span>
      <span className="text-[var(--ink-3)]">·</span>
      <span className="app-table-meta">{line.quantityLoaded} loaded</span>
    </span>
  );
  if (readOnly) return quantities;

  return (
    <ViewEdit
      variant="inline"
      editLabel="Edit"
      view={quantities}
      edit={({ onCancel }) => (
        <div className="flex flex-wrap gap-2 items-end py-1">
          <form
            action={updateJobInventoryLine}
            className="flex flex-wrap gap-2 items-end"
          >
            <input type="hidden" name="id" value={line.id} />
            <input type="hidden" name="jobId" value={jobId} />
            <label className="text-xs text-[var(--ink-2)]">
              Assigned
              <input
                name="quantityAssigned"
                type="number"
                min={1}
                required
                defaultValue={line.quantityAssigned}
                className="mt-1 w-20 rounded border border-[var(--line)] px-2 py-1.5 text-sm tabular-nums"
              />
            </label>
            <Button type="submit" variant="outline" size="sm" className="h-[34px]">
              Save
            </Button>
          </form>
          <form
            action={updateQuantityLoaded}
            className="flex flex-wrap gap-2 items-end"
          >
            <input type="hidden" name="id" value={line.id} />
            <input type="hidden" name="jobId" value={jobId} />
            <label className="text-xs text-[var(--ink-2)]">
              Loaded
              <input
                name="quantityLoaded"
                type="number"
                min={0}
                max={line.quantityAssigned}
                required
                defaultValue={line.quantityLoaded}
                className="mt-1 w-20 rounded border border-[var(--line)] px-2 py-1.5 text-sm tabular-nums"
              />
            </label>
            <Button type="submit" variant="outline" size="sm" className="h-[34px]">
              Save
            </Button>
          </form>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-[34px]"
            onClick={onCancel}
          >
            Cancel
          </Button>
        </div>
      )}
    />
  );
}
