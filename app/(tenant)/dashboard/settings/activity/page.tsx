import Link from "next/link";
import { redirect } from "next/navigation";
import { ActivityLogPanel } from "@/components/settings/activity-log-panel";
import { PageHeader } from "@/components/ui/page-header";
import { canManageJobs } from "@/lib/auth/permissions";
import { requireSession } from "@/lib/org/context";

export default async function SettingsActivityPage() {
  const session = await requireSession();
  if (!canManageJobs(session.user)) redirect("/dashboard/settings");

  return (
    <div className="space-y-6">
      <div>
        <Link href="/dashboard/settings" className="lp-link-quiet text-sm">
          ← Settings
        </Link>
        <PageHeader
          className="mt-2"
          title="Activity log"
          description="Recent actions in your organization. Managers only."
        />
      </div>

      <ActivityLogPanel orgId={session.user.orgId} />
    </div>
  );
}
