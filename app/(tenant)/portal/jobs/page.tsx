import { requestJob, listPortalJobs } from "@/lib/actions/portal-jobs";
import { getSessionClientCompany, requireSession } from "@/lib/org/context";
import { getOrgTimeZone } from "@/lib/org/time-zone";
import { groupJobsForList } from "@/lib/jobs/status";
import { CollapsedJobs } from "@/components/jobs/collapsed-jobs";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { JobRequestFields } from "@/components/portal/job-request-fields";
import { PortalJobsListTable } from "@/components/portal/portal-jobs-list-table";

export default async function PortalJobsPage() {
  const session = await requireSession();
  const timeZone = await getOrgTimeZone(session.user.orgId);
  const company = await getSessionClientCompany(session);
  const jobList = company ? await listPortalJobs(session.user.orgId) : [];
  const {
    active: activeJobs,
    denied: rejectedJobs,
    cancelled: cancelledJobs,
  } = groupJobsForList(jobList);

  return (
    <div className="space-y-8" data-demo-tour="portal-jobs">
      <PageHeader
        title="Jobs"
        description={`Track status for ${company?.name ?? "your company"}. Submit a new request when you need one.`}
      />

      {!company ? (
        <p className="app-empty">
          Your account is not linked to a client company yet.
        </p>
      ) : (
        <section className="space-y-3">
          <h2 className="lp-section-title">
            Your jobs
            <span className="lp-section-meta">({activeJobs.length})</span>
          </h2>

          {activeJobs.length === 0 ? (
            <p className="app-empty">
              No jobs yet. Use + New request below when you need one.
            </p>
          ) : (
            <PortalJobsListTable jobs={activeJobs} timeZone={timeZone} />
          )}

          <CollapsedJobs label="Cancelled" count={cancelledJobs.length}>
            <PortalJobsListTable jobs={cancelledJobs} timeZone={timeZone} />
          </CollapsedJobs>
          <CollapsedJobs label="Rejected" count={rejectedJobs.length}>
            <PortalJobsListTable jobs={rejectedJobs} timeZone={timeZone} />
          </CollapsedJobs>

          <details className="group border-t border-[var(--border)] pt-4">
            <summary className="cursor-pointer list-none text-sm text-[var(--ink-2)] hover:text-[var(--ink)] select-none [&::-webkit-details-marker]:hidden">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span className="text-[var(--ink-3)] group-open:hidden" aria-hidden>
                  +
                </span>
                <span
                  className="hidden text-[var(--ink-3)] group-open:inline"
                  aria-hidden
                >
                  −
                </span>
                New request
              </span>
            </summary>
            <div className="mt-3 max-w-xl space-y-3">
              <p className="app-table-meta">
                Submits as a draft for the team to accept or deny. You can edit
                it until they answer.
              </p>
              <form action={requestJob} className="space-y-3">
                <JobRequestFields />
                <Button type="submit">Submit request</Button>
              </form>
            </div>
          </details>
        </section>
      )}
    </div>
  );
}
