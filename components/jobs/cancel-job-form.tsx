import { CollapsibleAdd } from "@/components/jobs/collapsible-add";
import { ConfirmSubmitButton } from "@/components/ui/confirm-submit-button";
import { cancelJob } from "@/lib/actions/jobs";
import { unitsOutMessage } from "@/lib/jobs/units-out";

/** Cancel an upcoming or ready job. `unitsOut` > 0 explains what blocks it. */
export function CancelJobForm({
  jobId,
  unitsOut,
}: {
  jobId: string;
  unitsOut: number;
}) {
  return (
    <CollapsibleAdd label="Cancel job">
      {unitsOut > 0 ? (
        <p className="text-sm text-[var(--ink-2)]">
          {unitsOutMessage(unitsOut, "cancel")}
        </p>
      ) : (
        <form action={cancelJob} className="space-y-2">
          <input type="hidden" name="id" value={jobId} />
          <p className="text-sm text-[var(--ink-2)]">
            Frees its inventory and vehicles right away and emails the assigned
            crew and the client. A cancelled job can’t be reopened, only duplicated.
          </p>
          <label className="block text-sm text-[var(--ink-2)]">
            Reason (optional, sent to the crew, not the client)
            <textarea
              name="reason"
              rows={2}
              maxLength={500}
              className="mt-1 w-full rounded border border-[var(--line)] px-3 py-2 text-sm"
            />
          </label>
          <ConfirmSubmitButton
            message="Cancel this job? Its inventory and vehicles are released and the crew and client are told. This can’t be undone."
            variant="destructive"
            size="sm"
          >
            Cancel job
          </ConfirmSubmitButton>
        </form>
      )}
    </CollapsibleAdd>
  );
}
