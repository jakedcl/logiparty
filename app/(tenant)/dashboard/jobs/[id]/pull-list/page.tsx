import { notFound, redirect } from "next/navigation";
import { JobPullListView } from "@/components/jobs/job-pull-list";
import { canManageJobs } from "@/lib/auth/permissions";
import { getJobPullList } from "@/lib/actions/job-pull-list";
import { requireSession } from "@/lib/org/context";
import { getOrgTimeZone } from "@/lib/org/time-zone";

export default async function JobPullListPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireSession();
  const timeZone = await getOrgTimeZone(session.user.orgId);
  if (!canManageJobs(session.user)) redirect("/dashboard");

  const { id } = await params;
  const data = await getJobPullList(session.user.orgId, id);
  if (!data) notFound();

  return (
    <JobPullListView
      timeZone={timeZone}
      data={data}
      backHref={`/dashboard/jobs/${id}`}
      backLabel="Job"
    />
  );
}