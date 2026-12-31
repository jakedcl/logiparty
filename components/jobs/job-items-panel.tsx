import { CollapsibleAdd } from "@/components/jobs/collapsible-add";
import { InventorySourceToggle } from "@/components/jobs/inventory-source-toggle";
import { JobItemPhoto, jobItemDetail } from "@/components/jobs/job-item-photo";
import { JobPanel } from "@/components/jobs/job-panel";
import { JobQuantity } from "@/components/jobs/job-quantity";
import { QuietRemove } from "@/components/jobs/quiet-remove";
import { Button } from "@/components/ui/button";
import { PlainRow, PlainRows } from "@/components/ui/plain-rows";
import type { JobDetailLine } from "@/lib/actions/dashboard-job-detail";
import {
  addJobInventoryLine,
  deleteJobInventoryLine,
  updateJobInventoryLine,
} from "@/lib/actions/job-inventory";
import { quantityStillOut } from "@/lib/jobs/out-late";
import { pieces } from "@/lib/jobs/stages";

function RemoveItem({ jobId, line }: { jobId: string; line: JobDetailLine }) {
  const unitsOut = quantityStillOut(line);
  return (
    <QuietRemove>
      {unitsOut > 0 ? (
        <p className="max-w-56 px-2.5 py-1.5 text-left text-sm text-[var(--ink-2)]">
          {unitsOut} still loaded or out. Check {unitsOut === 1 ? "it" : "them"}{" "}
          in, or set loaded to 0, to remove this item.
        </p>
      ) : (
        <form action={deleteJobInventoryLine}>
          <input type="hidden" name="id" value={line.id} />
          <input type="hidden" name="jobId" value={jobId} />
          <button type="submit">Remove</button>
        </form>
      )}
    </QuietRemove>
  );
}

/** Plan stage: which items the job needs and how many. */
export function JobItemsPanel({
  jobId,
  lines,
  source,
  pickerItems,
  readOnly,
}: {
  jobId: string;
  lines: JobDetailLine[];
  source: "client" | "org";
  pickerItems: { id: string; label: string }[];
  /** Cancelled jobs: show quantities without edit, add or remove. */
  readOnly: boolean;
}) {
  return (
    <JobPanel id="job-inventory" title="Items">
      {lines.length === 0 ? (
        <p className="lp-rows-empty">No items on this job yet.</p>
      ) : (
        <PlainRows className="lp-rows-photo">
          {lines.map((line) => (
            <PlainRow
              key={line.id}
              lead={<JobItemPhoto url={line.photoUrl} />}
              title={line.itemName}
              detail={jobItemDetail(line)}
              aside={
                <JobQuantity
                  jobId={jobId}
                  lineId={line.id}
                  itemName={line.itemName}
                  action={updateJobInventoryLine}
                  field="quantityAssigned"
                  label="Quantity"
                  value={line.quantityAssigned}
                  min={Math.max(1, line.quantityLoaded)}
                  readOnly={readOnly}
                >
                  {pieces(line.quantityAssigned)}
                </JobQuantity>
              }
              action={
                readOnly ? undefined : <RemoveItem jobId={jobId} line={line} />
              }
            />
          ))}
        </PlainRows>
      )}

      <CollapsibleAdd label="Add item" hidden={readOnly}>
        <div className="space-y-3">
          <InventorySourceToggle jobId={jobId} source={source} />
          <form action={addJobInventoryLine} className="space-y-2">
            <input type="hidden" name="jobId" value={jobId} />
            <input type="hidden" name="itemType" value={source} />
            {pickerItems.length === 0 ? (
              <p className="text-sm text-[var(--ink-2)]">
                {source === "org"
                  ? "You have no equipment in inventory yet."
                  : "This client has no items in inventory yet."}{" "}
                Add some under Inventory first.
              </p>
            ) : (
              <>
                <label className="block text-sm text-[var(--ink-2)]">
                  Item
                  <select
                    name="itemId"
                    required
                    className="mt-1 w-full rounded border border-[var(--line)] bg-white px-3 py-2 text-sm"
                  >
                    <option value="">Select…</option>
                    {pickerItems.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm text-[var(--ink-2)]">
                  Quantity
                  <input
                    name="quantityAssigned"
                    type="number"
                    min={1}
                    required
                    defaultValue={1}
                    className="mt-1 w-full rounded border border-[var(--line)] px-3 py-2 text-sm"
                  />
                </label>
                <Button type="submit">Add to job</Button>
              </>
            )}
          </form>
        </div>
      </CollapsibleAdd>
    </JobPanel>
  );
}
