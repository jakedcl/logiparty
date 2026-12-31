import { CollapsibleAdd } from "@/components/jobs/collapsible-add";
import { Button } from "@/components/ui/button";
import { PlainRow, PlainRows } from "@/components/ui/plain-rows";
import { removeMyJobAssignment } from "@/lib/actions/job-crew";
import {
  assignmentPhaseLabel,
  assignmentRoleLabel,
} from "@/lib/format/assignment";

type Row = { id: string; phase: string; assignedRole: string };

export function CrewSelfRemoveForms({
  jobId,
  rows,
}: {
  jobId: string;
  rows: Row[];
}) {
  if (rows.length === 0) return null;

  return (
    <CollapsibleAdd label="Can’t make it?">
      <p className="lp-row-detail">
        Take yourself off a shift. Your managers will see it needs someone.
      </p>
      <PlainRows>
        {rows.map((row) => (
          <PlainRow
            key={row.id}
            title={assignmentPhaseLabel(row.phase)}
            detail={assignmentRoleLabel(row.assignedRole)}
          >
            <form action={removeMyJobAssignment} className="lp-row-form">
              <input type="hidden" name="id" value={row.id} />
              <input type="hidden" name="jobId" value={jobId} />
              <label className="lp-row-detail block">
                Reason (optional)
                <textarea
                  name="reason"
                  rows={2}
                  className="mt-1 w-full rounded-md border border-[var(--line)] bg-white px-3 py-2 text-base text-[var(--ink)]"
                />
              </label>
              <div>
                <Button type="submit" variant="outline">
                  Take me off this shift
                </Button>
              </div>
            </form>
          </PlainRow>
        ))}
      </PlainRows>
    </CollapsibleAdd>
  );
}
