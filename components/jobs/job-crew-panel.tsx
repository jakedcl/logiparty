import { Button } from "@/components/ui/button";
import { addLaborFromActualHoursToDraftInvoice } from "@/lib/actions/crew-hours-billing";
import {
  deleteJobAssignment,
  updateJobAssignmentActualHours,
  type JobAssignmentView,
} from "@/lib/actions/job-crew";
import {
  aggregateActualHoursByPhaseRole,
  sumActualHours,
} from "@/lib/jobs/crew-actual-hours";
import { CollapsibleAdd } from "@/components/jobs/collapsible-add";
import { JobPanel } from "@/components/jobs/job-panel";
import { QuietRemove } from "@/components/jobs/quiet-remove";
import type { ReactNode } from "react";
import {
  assignmentPhaseLabel,
  assignmentRoleLabel,
} from "@/lib/format/assignment";

type Props = {
  jobId: string;
  crewAssignments: JobAssignmentView[];
  canBillLabor: boolean;
  addAssignmentForm: ReactNode;
};

function formatHours(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, "");
}

export function JobCrewPanel({
  jobId,
  crewAssignments,
  canBillLabor,
  addAssignmentForm,
}: Props) {
  const hourRows = crewAssignments.map((row) => ({
    phase: row.phase,
    assignedRole: row.assignedRole,
    actualHours: row.actualHours,
  }));
  const totalHours = sumActualHours(hourRows);
  const byPhaseRole = aggregateActualHoursByPhaseRole(hourRows);
  const hasBillableHours = totalHours > 0;

  return (
    <JobPanel id="job-crew" title="Crew" count={crewAssignments.length}>
      {crewAssignments.length === 0 ? (
        <p className="text-sm text-neutral-500">No crew assigned yet.</p>
      ) : (
        <div className="space-y-3">
          <div className="lp-table-wrap">
            <table className="w-full min-w-[32rem] text-sm text-left">
              <thead>
                <tr>
                  <th className="py-2 px-3 font-medium">Person</th>
                  <th className="py-2 px-3 font-medium">Phase</th>
                  <th className="py-2 px-3 font-medium">Role</th>
                  <th className="py-2 px-3 font-medium w-36">Actual hrs</th>
                  <th className="py-2 px-2 font-medium w-10">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {crewAssignments.map((row) => (
                  <tr key={row.id}>
                    <td className="py-2 px-3">
                      <p className="font-medium text-neutral-900">
                        {row.userLabel}
                      </p>
                      {row.userEmail ? (
                        <p className="text-xs text-neutral-500">
                          {row.userEmail}
                        </p>
                      ) : null}
                    </td>
                    <td className="py-2 px-3 text-neutral-700 whitespace-nowrap">
                      {assignmentPhaseLabel(row.phase)}
                    </td>
                    <td className="py-2 px-3 text-neutral-700">
                      {assignmentRoleLabel(row.assignedRole)}
                    </td>
                    <td className="py-2 px-3">
                      <form
                        action={updateJobAssignmentActualHours}
                        className="flex flex-wrap items-center gap-1"
                      >
                        <input type="hidden" name="id" value={row.id} />
                        <input type="hidden" name="jobId" value={jobId} />
                        <input
                          name="actualHours"
                          type="number"
                          min={0}
                          max={999.99}
                          step={0.25}
                          defaultValue={row.actualHours ?? ""}
                          placeholder="—"
                          className="w-20 border border-neutral-200 rounded px-2 py-1 text-sm"
                          aria-label={`Actual hours for ${row.userLabel}`}
                        />
                        <Button type="submit" variant="outline" size="sm">
                          Save
                        </Button>
                      </form>
                    </td>
                    <td className="py-2 px-2 text-right">
                      <QuietRemove>
                        <form action={deleteJobAssignment}>
                          <input type="hidden" name="id" value={row.id} />
                          <input type="hidden" name="jobId" value={jobId} />
                          <button type="submit">Remove</button>
                        </form>
                      </QuietRemove>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {byPhaseRole.length > 0 ? (
            <div className="text-xs text-neutral-600 space-y-1">
              <p className="font-medium text-neutral-800">
                Actual hours total: {formatHours(totalHours)}
              </p>
              <ul className="list-disc pl-4">
                {byPhaseRole.map((g) => (
                  <li key={`${g.phase}-${g.assignedRole}`}>
                    {assignmentPhaseLabel(g.phase)} ·{" "}
                    {assignmentRoleLabel(g.assignedRole)}:{" "}
                    {formatHours(g.totalHours)} hrs
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-xs text-neutral-500">
              Enter actual hours per assignment after the job for labor billing.
            </p>
          )}

          {canBillLabor && hasBillableHours ? (
            <form action={addLaborFromActualHoursToDraftInvoice}>
              <input type="hidden" name="jobId" value={jobId} />
              <Button type="submit" size="sm" variant="secondary">
                Add labor from actual hours
              </Button>
            </form>
          ) : canBillLabor ? (
            <p className="text-xs text-neutral-500">
              Save actual hours on crew rows to add pre-filled labor lines to a
              draft invoice.
            </p>
          ) : null}
        </div>
      )}

      <CollapsibleAdd label="Assign crew">{addAssignmentForm}</CollapsibleAdd>
    </JobPanel>
  );
}