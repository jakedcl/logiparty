import { requestJob, listPortalJobs } from "@/lib/actions/portal-jobs";
import { getSessionClientCompany, requireSession } from "@/lib/org/context";
import { getOrgTimeZone } from "@/lib/org/time-zone";
import { groupJobsForList } from "@/lib/jobs/status";
import { CollapsedJobs } from "@/components/jobs/collapsed-jobs";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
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
                Submits as a draft for the team to accept or deny. You cannot
                edit after sending.
              </p>
              <form action={requestJob} className="space-y-3">
                <label className="app-label">
                  Job name
                  <input
                    name="name"
                    required
                    placeholder="Job name"
                    className="lp-input mt-1"
                  />
                </label>
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="app-label">
                    Job start
                    <input
                      type="datetime-local"
                      name="jobStart"
                      className="lp-input mt-1"
                    />
                  </label>
                  <label className="app-label">
                    Job end
                    <input
                      type="datetime-local"
                      name="jobEnd"
                      className="lp-input mt-1"
                    />
                  </label>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="app-label">
                    On-site contact name
                    <input
                      name="clientPocName"
                      placeholder="Name"
                      className="lp-input mt-1"
                    />
                  </label>
                  <label className="app-label">
                    On-site contact phone
                    <input
                      name="clientPocPhone"
                      type="tel"
                      placeholder="Phone"
                      className="lp-input mt-1"
                    />
                  </label>
                </div>
                <label className="app-label">
                  Details for the team
                  <textarea
                    name="notes"
                    rows={3}
                    placeholder="Notes"
                    className="lp-input mt-1"
                  />
                </label>
                <Button type="submit">Submit request</Button>
              </form>
            </div>
          </details>
        </section>
      )}
    </div>
  );
}
