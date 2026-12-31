import { notFound, redirect } from "next/navigation";
import { JobPullListView } from "@/components/jobs/job-pull-list";
import { canViewMyJobs } from "@/lib/auth/permissions";
import { getJobPullList } from "@/lib/actions/job-pull-list";
import { requireSession } from "@/lib/org/context";
import { getOrgTimeZone } from "@/lib/org/time-zone";

export default async function MyJobPullListPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireSession();
  const timeZone = await getOrgTimeZone(session.user.orgId);
  if (!canViewMyJobs(session.user)) redirect("/dashboard");

  const { id } = await params;
  let data;
  try {
    data = await getJobPullList(session.user.orgId, id);
  } catch {
    redirect("/dashboard/my-jobs");
  }
  if (!data) notFound();

  return (
    <JobPullListView
      timeZone={timeZone}
      data={data}
      backHref={`/dashboard/my-jobs/${id}`}
      backLabel="My Job"
    />
  );
}