import { SetBreadcrumbTitle } from "@/components/layout/breadcrumb-title";
import { getMyJob } from "@/lib/actions/my-jobs";
import { requireSession } from "@/lib/org/context";

export default async function MyJobDetailLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await requireSession();
  const job = await getMyJob(session.user.orgId, id).catch(() => null);
  return (
    <>
      <SetBreadcrumbTitle title={job?.name || "My job"} />
      {children}
    </>
  );
}
