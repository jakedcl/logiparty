import type { ReactNode } from "react";
import { CollapsibleAdd } from "@/components/jobs/collapsible-add";
import { JobPanel } from "@/components/jobs/job-panel";
import { QuietRemove } from "@/components/jobs/quiet-remove";
import { PlainRow, PlainRows } from "@/components/ui/plain-rows";
import { deleteJobAssignment, type JobAssignmentView } from "@/lib/actions/job-crew";
import { assignmentPhaseLabel, assignmentRoleLabel } from "@/lib/format/assignment";

type Props = {
  jobId: string;
  crewAssignments: JobAssignmentView[];
  canAssign: boolean;
  addAssignmentForm: ReactNode;
};

/** Plan stage: who is on load-in and load-out. Hours live under Billing. */
export function JobCrewPanel({
  jobId,
  crewAssignments,
  canAssign,
  addAssignmentForm,
}: Props) {
  return (
    <JobPanel id="job-crew" title="Crew">
      {crewAssignments.length === 0 ? (
        <p className="lp-rows-empty">No crew assigned yet.</p>
      ) : (
        <PlainRows>
          {crewAssignments.map((row) => (
            <PlainRow
              key={row.id}
              title={row.userLabel}
              detail={`${assignmentPhaseLabel(row.phase)}, ${assignmentRoleLabel(row.assignedRole)}`}
              action={
                <QuietRemove>
                  <form action={deleteJobAssignment}>
                    <input type="hidden" name="id" value={row.id} />
                    <input type="hidden" name="jobId" value={jobId} />
                    <button type="submit">Remove</button>
                  </form>
                </QuietRemove>
              }
            />
          ))}
        </PlainRows>
      )}

      <CollapsibleAdd label="Assign crew" hidden={!canAssign}>
        {addAssignmentForm}
      </CollapsibleAdd>
    </JobPanel>
  );
}
