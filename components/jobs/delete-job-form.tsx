import { ActionForm } from "@/components/ui/action-form";
import { ConfirmSubmitButton } from "@/components/ui/confirm-submit-button";
import { deleteJob } from "@/lib/actions/jobs";

export function DeleteJobForm({
  jobId,
  jobName,
}: {
  jobId: string;
  jobName: string;
}) {
  return (
    <ActionForm action={deleteJob} className="space-y-2">
      <input type="hidden" name="id" value={jobId} />
      <ConfirmSubmitButton
        message={`Delete ${jobName}? Its crew, inventory list and documents go with it. This can’t be undone.`}
        className="text-sm text-neutral-400 hover:text-red-700"
      >
        Delete job
      </ConfirmSubmitButton>
    </ActionForm>
  );
}
