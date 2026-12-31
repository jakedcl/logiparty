import { redirect } from "next/navigation";
import { canViewMyJobs } from "@/lib/auth/permissions";
import { listMyJobs } from "@/lib/actions/my-jobs";
import { requireSession } from "@/lib/org/context";
import { getOrgTimeZone } from "@/lib/org/time-zone";
import { parseYearMonth, todayKey } from "@/lib/jobs/calendar";
import { getEffectiveNow } from "@/lib/time/effective-now";
import { groupJobsForList } from "@/lib/jobs/status";
import { CollapsedJobs } from "@/components/jobs/collapsed-jobs";
import { JobsMonthCalendar } from "@/components/jobs/jobs-month-calendar";
import { JobsViewToggle } from "@/components/jobs/jobs-view-toggle";
import { MyJobsListTable } from "@/components/jobs/my-jobs-list-table";
import { PageHeader } from "@/components/ui/page-header";

export default async function MyJobsPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; month?: string }>;
}) {
  const session = await requireSession();
  if (!canViewMyJobs(session.user)) redirect("/dashboard");

  const params = await searchParams;
  const view = params.view === "calendar" ? "calendar" : "list";
  const timeZone = await getOrgTimeZone(session.user.orgId);
  const effectiveNow = await getEffectiveNow();
  const { year, month } = parseYearMonth(
    params.month,
    effectiveNow,
    timeZone
  );
  const calendarTodayKey = todayKey(effectiveNow, timeZone);

  const allJobs = await listMyJobs(session.user.orgId);
  const jobs = allJobs.filter((job) => job.status !== "cancelled");
  const cancelledJobs = groupJobsForList(allJobs).cancelled;

  const calendarJobs = jobs.map((job) => ({
    id: job.id,
    name: job.name,
    status: job.status,
    clientLabel: job.clientCompanyName,
    jobStart: job.jobStart,
    jobEnd: job.jobEnd,
  }));

  return (
    <div className="space-y-8" data-demo-tour="my-jobs">
      <PageHeader
        title="My Jobs"
        description="Jobs where you have a load-in or load-out assignment."
        actions={
          <JobsViewToggle
            basePath="/dashboard/my-jobs"
            view={view}
            month={params.month}
          />
        }
      />

      {jobs.length === 0 ? (
        <p className="app-empty">
          No assigned jobs yet. A manager will add you to a crew.
        </p>
      ) : view === "calendar" ? (
        <JobsMonthCalendar
          jobs={calendarJobs}
          hrefBase="/dashboard/my-jobs"
          year={year}
          month={month}
          todayKey={calendarTodayKey}
          timeZone={timeZone}
        />
      ) : (
        <MyJobsListTable jobs={jobs} timeZone={timeZone} />
      )}
      {view === "list" ? (
        <CollapsedJobs label="Cancelled" count={cancelledJobs.length}>
          <MyJobsListTable jobs={cancelledJobs} timeZone={timeZone} />
        </CollapsedJobs>
      ) : null}
    </div>
  );
}