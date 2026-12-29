import { removeMyJobAssignment } from "@/lib/actions/job-crew";
import {
  assignmentPhaseLabel,
  assignmentRoleLabel,
} from "@/lib/format/assignment";
import { Button } from "@/components/ui/button";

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
    <section className="space-y-3 border-t border-[var(--line)] pt-5">
      <div>
        <h2 className="app-section-label">Your crew slots</h2>
        <p className="app-table-meta mt-1">
          Can’t make a shift? Remove yourself — managers will see the open slot.
        </p>
      </div>
      {rows.map((row) => (
        <form
          key={row.id}
          action={removeMyJobAssignment}
          className="space-y-2 rounded-md border border-[var(--line)] p-3"
        >
          <input type="hidden" name="id" value={row.id} />
          <input type="hidden" name="jobId" value={jobId} />
          <p className="text-[13.5px] font-medium text-[var(--ink)]">
            {assignmentPhaseLabel(row.phase)} ·{" "}
            {assignmentRoleLabel(row.assignedRole)}
          </p>
          <label className="block app-table-meta">
            Reason (optional)
            <textarea
              name="reason"
              rows={2}
              className="mt-1 w-full rounded-md border border-[var(--line)] bg-white px-2 py-1.5 text-base text-[var(--ink)]"
              placeholder="Schedule conflict, illness, etc."
            />
          </label>
          <Button type="submit" variant="outline" size="sm">
            Remove me from this slot
          </Button>
        </form>
      ))}
    </section>
  );
}
