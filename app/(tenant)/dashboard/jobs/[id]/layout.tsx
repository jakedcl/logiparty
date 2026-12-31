import { SetBreadcrumbTitle } from "@/components/layout/breadcrumb-title";
import { getJob } from "@/lib/actions/jobs";
import { requireSession } from "@/lib/org/context";

export default async function JobDetailLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await requireSession();
  const job = await getJob(session.user.orgId, id).catch(() => null);
  return (
    <>
      <SetBreadcrumbTitle title={job?.name || "Job"} />
      {children}
    </>
  );
}
