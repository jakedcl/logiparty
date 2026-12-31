"use client";

import { startTransition, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

type Props = {
  jobId: string;
  lineId: string;
  itemName: string;
  action: (formData: FormData) => Promise<void>;
  /** Form field the action reads. */
  field: "quantityAssigned" | "quantityLoaded";
  /** What the number means, read aloud with the item name. */
  label: string;
  value: number;
  min: number;
  max?: number;
  readOnly?: boolean;
  /** The count as shown when not editing. */
  children: ReactNode;
};

/** A count at the end of an item row that turns into a number box to change it. */
export function JobQuantity({
  jobId,
  lineId,
  itemName,
  action,
  field,
  label,
  value,
  min,
  max,
  readOnly = false,
  children,
}: Props) {
  const [editing, setEditing] = useState(false);

  if (!editing) {
    return (
      <span className="flex items-baseline gap-3 md:justify-end">
        <span className="lp-row-aside-main tabular-nums">{children}</span>
        {readOnly ? null : (
          <button
            type="button"
            className="lp-row-edit"
            aria-label={`Change ${label.toLowerCase()} for ${itemName}`}
            onClick={() => setEditing(true)}
          >
            Change
          </button>
        )}
      </span>
    );
  }

  return (
    <form
      action={async (formData) => {
        await action(formData);
        // Close together with the new count, not a moment before it.
        startTransition(() => setEditing(false));
      }}
      className="flex flex-wrap items-center gap-2"
    >
      <input type="hidden" name="id" value={lineId} />
      <input type="hidden" name="jobId" value={jobId} />
      <input
        name={field}
        type="number"
        min={min}
        max={max}
        required
        autoFocus
        defaultValue={value}
        aria-label={`${label} for ${itemName}`}
        className="w-20 rounded border border-[var(--line)] px-2 py-1.5 text-base tabular-nums md:text-sm"
        inputMode="numeric"
      />
      <Button type="submit" size="sm">
        Save
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => setEditing(false)}
      >
        Cancel
      </Button>
    </form>
  );
}
