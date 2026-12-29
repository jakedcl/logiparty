import { redirect } from "next/navigation";
import { TimeOffPanel } from "@/components/settings/time-off-panel";
import { PageHeader } from "@/components/ui/page-header";
import {
  canReviewAvailability,
  canSubmitAvailability,
} from "@/lib/auth/permissions";
import { requireSession } from "@/lib/org/context";

export default async function SettingsTimeOffPage() {
  const session = await requireSession();
  const canSubmit = canSubmitAvailability(session.user);
  const canReview = canReviewAvailability(session.user);

  if (!canSubmit && !canReview) redirect("/dashboard/settings");

  return (
    <div className="space-y-8">
      <PageHeader
        title="Time off"
        description="Request time off. Managers approve before you are assigned to overlapping jobs."
      />

      <TimeOffPanel
        orgId={session.user.orgId}
        canSubmit={canSubmit}
        canReview={canReview}
      />
    </div>
  );
}
