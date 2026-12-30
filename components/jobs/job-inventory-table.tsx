import { QuietRemove } from "@/components/jobs/quiet-remove";
import {
  JobInventoryLineRow,
  type JobInventoryLineRowData,
} from "@/components/jobs/job-inventory-line-row";
import { DataTable } from "@/components/ui/data-table";
import { TwoLineCell } from "@/components/ui/two-line-cell";
import { deleteJobInventoryLine } from "@/lib/actions/job-inventory";

function itemSecondary(line: JobInventoryLineRowData): string {
  const typeLabel =
    line.itemType === "org"
      ? "Our inventory"
      : line.itemType === "client"
        ? "Client"
        : line.itemType;
  return [line.itemSku, typeLabel].filter(Boolean).join(" · ");
}

function RemoveInventoryLine({
  jobId,
  lineId,
}: {
  jobId: string;
  lineId: string;
}) {
  return (
    <QuietRemove>
      <form action={deleteJobInventoryLine}>
        <input type="hidden" name="id" value={lineId} />
        <input type="hidden" name="jobId" value={jobId} />
        <button type="submit">Remove</button>
      </form>
    </QuietRemove>
  );
}

export function JobInventoryTable({
  jobId,
  lines,
  readOnly = false,
}: {
  jobId: string;
  lines: JobInventoryLineRowData[];
  /** Cancelled jobs: show quantities without edit or remove. */
  readOnly?: boolean;
}) {
  if (lines.length === 0) {
    return <p className="app-empty">No inventory assigned yet.</p>;
  }

  return (
    <DataTable
      columns={[
        {
          id: "item",
          header: "Item",
          render: (line) => (
            <TwoLineCell
              primary={line.itemName}
              secondary={itemSecondary(line)}
            />
          ),
        },
        {
          id: "qty",
          header: "Qty",
          headerClassName: "w-[13rem]",
          cellClassName: "whitespace-nowrap",
          render: (line) => (
            <JobInventoryLineRow jobId={jobId} line={line} readOnly={readOnly} />
          ),
        },
        {
          id: "actions",
          header: <span className="sr-only">Actions</span>,
          headerClassName: "w-10",
          align: "right",
          render: (line) =>
            readOnly ? null : (
              <RemoveInventoryLine jobId={jobId} lineId={line.id} />
            ),
        },
      ]}
      rows={lines}
      getRowKey={(line) => line.id}
      mobileCard={(line) => ({
        title: line.itemName,
        subtitle: itemSecondary(line),
        footer: (
          <>
            <div className="min-w-0 flex-1">
              <JobInventoryLineRow
                jobId={jobId}
                line={line}
                readOnly={readOnly}
              />
            </div>
            {readOnly ? null : (
              <RemoveInventoryLine jobId={jobId} lineId={line.id} />
            )}
          </>
        ),
      })}
    />
  );
}
