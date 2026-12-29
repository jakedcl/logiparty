import Link from "next/link";
import { redirect } from "next/navigation";
import { canManageJobs } from "@/lib/auth/permissions";
import {
  listJobClientCompanies,
  listJobLeadCandidates,
  listJobs,
} from "@/lib/actions/jobs";
import { requireSession } from "@/lib/org/context";
import { parseYearMonth, todayKey } from "@/lib/jobs/calendar";
import { getEffectiveNow } from "@/lib/time/effective-now";
import { JobsMonthCalendar } from "@/components/jobs/jobs-month-calendar";
import { JobsViewToggle } from "@/components/jobs/jobs-view-toggle";
import { NewJobModal } from "@/components/jobs/new-job-modal";
import { PageHeader } from "@/components/ui/page-header";
import { JobsListTable } from "@/components/jobs/jobs-list-table";
import { cn } from "@/lib/utils";

function jobsHref(opts: {
  view: "list" | "calendar";
  month?: string;
  clientId?: string;
}): string {
  const params = new URLSearchParams();
  if (opts.view === "calendar") {
    params.set("view", "calendar");
    if (opts.month && /^\d{4}-\d{2}$/.test(opts.month)) {
      params.set("month", opts.month);
    }
  }
  if (opts.clientId) params.set("client", opts.clientId);
  const qs = params.toString();
  return qs ? `/dashboard/jobs?${qs}` : "/dashboard/jobs";
}

export default async function JobsPage({
  searchParams,
}: {
  searchParams: Promise<{
    view?: string;
    month?: string;
    date?: string;
    new?: string;
    client?: string;
  }>;
}) {
  const session = await requireSession();
  if (!canManageJobs(session.user)) redirect("/dashboard");

  const params = await searchParams;
  const openNew = params.new === "1";
  const view = params.view === "calendar" ? "calendar" : "list";
  const effectiveNow = await getEffectiveNow();
  const selectedDateKey =
    params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date)
      ? params.date
      : undefined;
  const { year, month } = parseYearMonth(
    params.month ?? selectedDateKey?.slice(0, 7),
    effectiveNow
  );
  const calendarTodayKey = todayKey(effectiveNow);

  const [jobList, companies, leadCandidates] = await Promise.all([
    listJobs(session.user.orgId),
    listJobClientCompanies(session.user.orgId),
    listJobLeadCandidates(session.user.orgId),
  ]);

  const companyName = new Map(companies.map((c) => [c.id, c.name]));
  const clientId =
    params.client && companies.some((c) => c.id === params.client)
      ? params.client
      : undefined;
  const selectedClientName = clientId
    ? (companyName.get(clientId) ?? "this client")
    : undefined;

  const scopedJobs = clientId
    ? jobList.filter((j) => j.clientCompanyId === clientId)
    : jobList;
  const activeJobs = scopedJobs.filter((j) => j.status !== "denied");
  const rejectedJobs = scopedJobs.filter((j) => j.status === "denied");

  const calendarJobs = activeJobs.map((job) => ({
    id: job.id,
    name: job.name,
    status: job.status,
    clientLabel: companyName.get(job.clientCompanyId) ?? "Client",
    jobStart: job.jobStart,
    jobEnd: job.jobEnd,
  }));

  const monthParam =
    params.month && /^\d{4}-\d{2}$/.test(params.month)
      ? params.month
      : undefined;
  const extraQuery = clientId ? `client=${encodeURIComponent(clientId)}` : undefined;
  const showClientFilter = companies.length > 1;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Jobs"
        description="Plan upcoming work, review client requests, and keep each run sheet up to date."
        actions={
          <div className="flex flex-col items-end gap-2">
            {companies.length > 0 ? (
              <NewJobModal
                companies={companies}
                leadCandidates={leadCandidates}
                defaultOpen={openNew}
              />
            ) : null}
            <JobsViewToggle
              basePath="/dashboard/jobs"
              view={view}
              month={params.month}
              client={clientId}
            />
          </div>
        }
      />

      {showClientFilter ? (
        <nav
          aria-label="Filter by client"
          className="flex flex-wrap items-center gap-1.5"
        >
          <Link
            href={jobsHref({ view, month: monthParam, clientId: undefined })}
            scroll={false}
            aria-current={!clientId ? "page" : undefined}
            className={cn(
              "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs",
              !clientId
                ? "border-[var(--ink)] bg-[var(--ink)] text-white"
                : "border-[var(--line)] text-[var(--ink-2)] hover:border-[var(--line-strong)] hover:text-[var(--ink)]"
            )}
          >
            All
          </Link>
          {companies.map((company) => {
            const selected = company.id === clientId;
            return (
              <Link
                key={company.id}
                href={jobsHref({
                  view,
                  month: monthParam,
                  clientId: company.id,
                })}
                scroll={false}
                aria-current={selected ? "page" : undefined}
                className={cn(
                  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs",
                  selected
                    ? "border-[var(--ink)] bg-[var(--ink)] text-white"
                    : "border-[var(--line)] text-[var(--ink-2)] hover:border-[var(--line-strong)] hover:text-[var(--ink)]"
                )}
              >
                {company.name}
              </Link>
            );
          })}
        </nav>
      ) : null}

      {view === "calendar" ? (
        <section className="space-y-3">
          <h2 className="app-section-label">
            Calendar
            <span className="lp-section-meta">({activeJobs.length})</span>
          </h2>
          {activeJobs.length === 0 ? (
            <p className="app-empty">
              {selectedClientName
                ? `No jobs for ${selectedClientName} to show on the calendar.`
                : "No jobs yet to show on the calendar."}
            </p>
          ) : (
            <JobsMonthCalendar
              jobs={calendarJobs}
              hrefBase="/dashboard/jobs"
              year={year}
              month={month}
              todayKey={calendarTodayKey}
              selectedDateKey={selectedDateKey}
              extraQuery={extraQuery}
            />
          )}
        </section>
      ) : (
        <section className="space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="app-section-label">
              {selectedClientName ?? "All jobs"}
              <span className="lp-section-meta">({activeJobs.length})</span>
            </h2>
          </div>

          {activeJobs.length === 0 ? (
            <p className="app-empty">
              {selectedClientName ? (
                <>
                  No jobs for {selectedClientName}.{" "}
                  <Link
                    href={jobsHref({ view: "list" })}
                    className="app-link"
                  >
                    Show all jobs
                  </Link>
                </>
              ) : (
                <>
                  No jobs yet.
                  {companies.length === 0 ? (
                    <>
                      {" "}
                      Add a{" "}
                      <Link href="/dashboard/clients" className="app-link">
                        client company
                      </Link>{" "}
                      before creating jobs.
                    </>
                  ) : (
                    " Use + New job to create one."
                  )}
                </>
              )}
            </p>
          ) : (
            <JobsListTable
              jobs={activeJobs}
              companyName={companyName}
              hrefBase="/dashboard/jobs"
            />
          )}

          {rejectedJobs.length > 0 ? (
            <details className="group border-t border-[var(--line)] pt-5">
              <summary className="cursor-pointer list-none text-sm text-[var(--ink-2)] hover:text-[var(--ink)] select-none [&::-webkit-details-marker]:hidden">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <span
                    className="text-[var(--ink-3)] group-open:hidden"
                    aria-hidden
                  >
                    +
                  </span>
                  <span
                    className="hidden text-[var(--ink-3)] group-open:inline"
                    aria-hidden
                  >
                    −
                  </span>
                  Rejected
                  <span className="lp-section-meta">
                    ({rejectedJobs.length})
                  </span>
                </span>
              </summary>
              <div className="mt-3">
                <JobsListTable
                  jobs={rejectedJobs}
                  companyName={companyName}
                  hrefBase="/dashboard/jobs"
                  actionLabel="View →"
                  showDraftHint={false}
                />
              </div>
            </details>
          ) : null}
        </section>
      )}
    </div>
  );
}
