import { CollapsibleAdd } from "@/components/jobs/collapsible-add";
import { JobPanel } from "@/components/jobs/job-panel";
import { QuietRemove } from "@/components/jobs/quiet-remove";
import { VehicleOptions } from "@/components/jobs/vehicle-options";
import { Button } from "@/components/ui/button";
import { PlainRow, PlainRows } from "@/components/ui/plain-rows";
import {
  assignFleetToJob,
  unassignFleetFromJob,
} from "@/lib/actions/job-fleet";
import type { JobFleetAssignmentView } from "@/lib/actions/job-fleet";
import type { AssignableVehicle } from "@/lib/jobs/vehicle-options";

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
    <JobPanel id="job-fleet" title="Truck">
      {fleetAssignments.length === 0 ? (
        <p className="lp-rows-empty">No truck assigned yet.</p>
      ) : (
        <PlainRows>
          {fleetAssignments.map((row) => (
            <PlainRow
              key={row.fleetVehicleId}
              title={row.vehicleName}
              detail={row.vehiclePlate ?? "No plate"}
              action={
                <RemoveFleetAssignment
                  jobId={jobId}
                  fleetVehicleId={row.fleetVehicleId}
                />
              }
            />
          ))}
        </PlainRows>
      )}

      <CollapsibleAdd label="Assign truck" hidden={!canAssign}>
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
                  <VehicleOptions vehicles={assignableFleet} />
                </select>
              </label>
              <Button type="submit">Assign truck</Button>
            </>
          )}
        </form>
      </CollapsibleAdd>
    </JobPanel>
  );
}
