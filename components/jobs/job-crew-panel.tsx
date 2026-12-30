import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { TwoLineCell } from "@/components/ui/two-line-cell";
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
  canAssign: boolean;
  addAssignmentForm: ReactNode;
};

function formatHours(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, "");
}

function CrewHoursForm({
  jobId,
  row,
}: {
  jobId: string;
  row: JobAssignmentView;
}) {
  return (
    <form
      action={updateJobAssignmentActualHours}
      className="flex flex-nowrap items-center gap-1"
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
        className="w-20 rounded border border-[var(--line)] px-2 py-1 text-sm"
        aria-label={`Actual hours for ${row.userLabel}`}
      />
      <Button type="submit" variant="outline" size="sm">
        Save
      </Button>
    </form>
  );
}

function RemoveCrewAssignment({
  jobId,
  assignmentId,
}: {
  jobId: string;
  assignmentId: string;
}) {
  return (
    <QuietRemove>
      <form action={deleteJobAssignment}>
        <input type="hidden" name="id" value={assignmentId} />
        <input type="hidden" name="jobId" value={jobId} />
        <button type="submit">Remove</button>
      </form>
    </QuietRemove>
  );
}

export function JobCrewPanel({
  jobId,
  crewAssignments,
  canBillLabor,
  canAssign,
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
        <p className="app-empty">No crew assigned yet.</p>
      ) : (
        <div className="space-y-3">
          <DataTable
            columns={[
              {
                id: "person",
                header: "Person",
                render: (row) => (
                  <TwoLineCell
                    primary={row.userLabel}
                    secondary={row.userEmail || undefined}
                  />
                ),
              },
              {
                id: "assignment",
                header: "Assignment",
                headerClassName: "w-[7.5rem]",
                render: (row) => (
                  <TwoLineCell
                    primary={assignmentPhaseLabel(row.phase)}
                    secondary={assignmentRoleLabel(row.assignedRole)}
                  />
                ),
              },
              {
                id: "hours",
                header: "Actual hrs",
                headerClassName: "w-[8.75rem]",
                cellClassName: "whitespace-nowrap",
                render: (row) => <CrewHoursForm jobId={jobId} row={row} />,
              },
              {
                id: "actions",
                header: <span className="sr-only">Actions</span>,
                headerClassName: "w-10",
                align: "right",
                render: (row) => (
                  <RemoveCrewAssignment jobId={jobId} assignmentId={row.id} />
                ),
              },
            ]}
            rows={crewAssignments}
            getRowKey={(row) => row.id}
            mobileCard={(row) => ({
              title: row.userLabel,
              subtitle: [
                row.userEmail,
                assignmentPhaseLabel(row.phase),
                assignmentRoleLabel(row.assignedRole),
              ]
                .filter(Boolean)
                .join(" · "),
              footer: (
                <>
                  <CrewHoursForm jobId={jobId} row={row} />
                  <RemoveCrewAssignment jobId={jobId} assignmentId={row.id} />
                </>
              ),
            })}
          />

          {byPhaseRole.length > 0 ? (
            <div className="space-y-1 text-xs text-[var(--ink-2)]">
              <p className="font-medium text-[var(--ink)]">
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
            <p className="app-table-meta">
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
            <p className="app-table-meta">
              Save actual hours on crew rows to add pre-filled labor lines to a
              draft invoice.
            </p>
          ) : null}
        </div>
      )}

      <CollapsibleAdd label="Assign crew" hidden={!canAssign}>
        {addAssignmentForm}
      </CollapsibleAdd>
    </JobPanel>
  );
}
