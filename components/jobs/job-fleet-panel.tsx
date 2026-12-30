import { CollapsibleAdd } from "@/components/jobs/collapsible-add";
import { JobPanel } from "@/components/jobs/job-panel";
import { QuietRemove } from "@/components/jobs/quiet-remove";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { TwoLineCell } from "@/components/ui/two-line-cell";
import {
  assignFleetToJob,
  unassignFleetFromJob,
} from "@/lib/actions/job-fleet";
import type { JobFleetAssignmentView } from "@/lib/actions/job-fleet";

type AssignableVehicle = {
  id: string;
  name: string;
  plate: string | null;
};

function RemoveFleetAssignment({
  jobId,
  fleetVehicleId,
}: {
  jobId: string;
  fleetVehicleId: string;
}) {
  return (
    <QuietRemove>
      <form action={unassignFleetFromJob}>
        <input type="hidden" name="jobId" value={jobId} />
        <input type="hidden" name="fleetVehicleId" value={fleetVehicleId} />
        <button type="submit">Remove</button>
      </form>
    </QuietRemove>
  );
}

export function JobFleetPanel({
  jobId,
  fleetAssignments,
  assignableFleet,
  canAssign,
}: {
  jobId: string;
  fleetAssignments: JobFleetAssignmentView[];
  assignableFleet: AssignableVehicle[];
  canAssign: boolean;
}) {
  return (
    <JobPanel id="job-fleet" title="Fleet" count={fleetAssignments.length}>
      {fleetAssignments.length === 0 ? (
        <p className="app-empty">No vehicles assigned yet.</p>
      ) : (
        <DataTable
          columns={[
            {
              id: "vehicle",
              header: "Vehicle",
              render: (row) => (
                <TwoLineCell
                  primary={row.vehicleName}
                  secondary={row.vehiclePlate ?? "No plate"}
                />
              ),
            },
            {
              id: "actions",
              header: <span className="sr-only">Actions</span>,
              headerClassName: "w-10",
              align: "right",
              render: (row) => (
                <RemoveFleetAssignment
                  jobId={jobId}
                  fleetVehicleId={row.fleetVehicleId}
                />
              ),
            },
          ]}
          rows={fleetAssignments}
          getRowKey={(row) => row.fleetVehicleId}
          mobileCard={(row) => ({
            title: row.vehicleName,
            subtitle: row.vehiclePlate ?? "No plate",
            footer: (
              <RemoveFleetAssignment
                jobId={jobId}
                fleetVehicleId={row.fleetVehicleId}
              />
            ),
          })}
        />
      )}

      <CollapsibleAdd label="Assign vehicle" hidden={!canAssign}>
        <form action={assignFleetToJob} className="space-y-2">
          <input type="hidden" name="jobId" value={jobId} />
          {assignableFleet.length === 0 ? (
            <p className="text-sm text-[var(--ink-3)]">
              No more active vehicles to assign. Add them under Fleet, or
              remove an assignment first.
            </p>
          ) : (
            <>
              <label className="block text-sm text-[var(--ink-2)]">
                Vehicle
                <select
                  name="fleetVehicleId"
                  required
                  className="mt-1 w-full rounded border border-[var(--line)] bg-white px-3 py-2 text-sm"
                >
                  <option value="">Select…</option>
                  {assignableFleet.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                      {v.plate ? ` (${v.plate})` : ""}
                    </option>
                  ))}
                </select>
              </label>
              <Button type="submit">Assign vehicle</Button>
            </>
          )}
        </form>
      </CollapsibleAdd>
    </JobPanel>
  );
}
