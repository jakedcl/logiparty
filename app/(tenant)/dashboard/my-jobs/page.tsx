import Link from "next/link";
import { redirect } from "next/navigation";
import { canUpdateQuantityLoaded, canViewMyJobs } from "@/lib/auth/permissions";
import { listMyJobs } from "@/lib/actions/my-jobs";
import { getSessionStaffTags, requireSession } from "@/lib/org/context";
import { getOrgTimeZone } from "@/lib/org/time-zone";
import { parseYearMonth, todayKey } from "@/lib/jobs/calendar";
import { getEffectiveNow } from "@/lib/time/effective-now";
import { groupMyShifts, shiftsHeading } from "@/lib/jobs/my-shifts";
import { CollapsedJobs } from "@/components/jobs/collapsed-jobs";
import { JobsMonthCalendar } from "@/components/jobs/jobs-month-calendar";
import { JobsViewToggle } from "@/components/jobs/jobs-view-toggle";
import { MyShiftRows } from "@/components/my-jobs/my-shift-rows";
import { JobPanel } from "@/components/jobs/job-panel";
import { PlainRow, PlainRows } from "@/components/ui/plain-rows";
import { formatShortWhen } from "@/lib/format/date";
import { pieces } from "@/lib/jobs/stages";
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
  const canCount = canUpdateQuantityLoaded(
    session.user,
    await getSessionStaffTags(session)
  );
  const { next, past, off, leftOut } = groupMyShifts(
    allJobs,
    effectiveNow,
    canCount
  );
  const rowProps = { now: effectiveNow, timeZone };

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
        title={shiftsHeading(next, effectiveNow, timeZone)}
        description="My Jobs"
        actions={
          <JobsViewToggle
            basePath="/dashboard/my-jobs"
            view={view}
            month={params.month}
          />
        }
      />

      {view === "calendar" ? (
        <JobsMonthCalendar
          jobs={calendarJobs}
          hrefBase="/dashboard/my-jobs"
          year={year}
          month={month}
          todayKey={calendarTodayKey}
          timeZone={timeZone}
        />
      ) : (
        <>
          {leftOut.length > 0 ? (
            <JobPanel id="left-out" title="Items still out">
              <PlainRows className="lp-rows-link">
                {leftOut.map((job) => (
                  <PlainRow
                    key={job.id}
                    title={
                      <Link href={`/dashboard/my-jobs/${job.id}?stage=returns`}>
                        {job.name}
                      </Link>
                    }
                    detail={
                      job.loadOutEnd
                        ? `Load-out ended ${formatShortWhen(job.loadOutEnd, timeZone)}`
                        : job.clientCompanyName
                    }
                    aside={
                      <span className="lp-row-problem">
                        {pieces(job.piecesOut)} to check in
                      </span>
                    }
                  />
                ))}
              </PlainRows>
            </JobPanel>
          ) : null}
          {next.length === 0 ? (
            <p className="app-empty">
              A manager will put you on a crew. Your shifts show here.
            </p>
          ) : leftOut.length > 0 ? (
            <JobPanel id="next-shifts" title="Your shifts">
              <MyShiftRows shifts={next} {...rowProps} />
            </JobPanel>
          ) : (
            <MyShiftRows shifts={next} {...rowProps} />
          )}
          <CollapsedJobs label="Past" count={past.length}>
            <MyShiftRows shifts={past} {...rowProps} />
          </CollapsedJobs>
          <CollapsedJobs label="Cancelled" count={off.length}>
            <MyShiftRows shifts={off} {...rowProps} showStatus />
          </CollapsedJobs>
        </>
      )}
    </div>
  );
}
