import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CancelJobForm } from "@/components/jobs/cancel-job-form";
import { CollapsibleAdd } from "@/components/jobs/collapsible-add";
import { DeleteJobForm } from "@/components/jobs/delete-job-form";
import { JobBillingStage } from "@/components/jobs/job-billing-stage";
import { JobCrewPanel } from "@/components/jobs/job-crew-panel";
import { JobDocuments } from "@/components/jobs/job-documents";
import { JobFleetPanel } from "@/components/jobs/job-fleet-panel";
import { JobItemsPanel } from "@/components/jobs/job-items-panel";
import { JobLocationRow } from "@/components/jobs/job-location-row";
import { JobMoreMenu } from "@/components/jobs/job-more-menu";
import { JobPanel } from "@/components/jobs/job-panel";
import { JobRequirementsEditor } from "@/components/jobs/job-requirements-editor";
import { JobStrikeStage } from "@/components/jobs/job-strike-stage";
import { JobSummaryEditor } from "@/components/jobs/job-summary-editor";
import { JobTruckStage } from "@/components/jobs/job-truck-stage";
import { KeepStageInUrl } from "@/components/jobs/keep-stage-in-url";
import { Button } from "@/components/ui/button";
import { ConfirmSubmitButton } from "@/components/ui/confirm-submit-button";
import { StatusBadge } from "@/components/ui/status-badge";
import { UnderlineTabs } from "@/components/ui/underline-tabs";
import { loadDashboardJobDetailCore } from "@/lib/actions/dashboard-job-detail";
import { listJobDocuments } from "@/lib/actions/documents";
import { listJobInvoices } from "@/lib/actions/invoices";
import { addJobAssignment } from "@/lib/actions/job-crew";
import { addJobLocation } from "@/lib/actions/job-locations";
import { listJobReturnCheckinLines } from "@/lib/actions/job-return-checkin";
import {
  acceptDraftJob,
  denyDraftJob,
  getJobCancellation,
} from "@/lib/actions/jobs";
import { canManageJobs, canUploadDocuments } from "@/lib/auth/permissions";
import {
  ASSIGNMENT_PHASES,
  ASSIGNMENT_ROLES,
  type JobDeliveryType,
} from "@/lib/db/schema";
import { assignmentPhaseLabel } from "@/lib/format/assignment";
import { formatJobDateTime } from "@/lib/format/date";
import {
  countPieces,
  currentJobStage,
  JOB_STAGE_LABELS,
  JOB_STAGES,
  jobSituation,
  missingAssignments,
  parseJobStage,
  returnsOverdue,
  strikeStarted,
  type JobStage,
  type StageInput,
} from "@/lib/jobs/stages";
import { isLockingStatus } from "@/lib/jobs/status";
import { requireSession } from "@/lib/org/context";
import { getOrgTimeZone } from "@/lib/org/time-zone";
import { isStorageConfigured } from "@/lib/storage/r2";
import {
  fileUploadDisabledMessageForRequest,
  photoUploadDisabledMessageForRequest,
} from "@/lib/storage/upload-notice";
import { getEffectiveNow } from "@/lib/time/effective-now";
import { toDateTimeLocalValue } from "@/lib/time/zone";

export default async function JobDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ inv?: string; stage?: string }>;
}) {
  const session = await requireSession();
  if (!canManageJobs(session.user)) redirect("/dashboard");
  const orgId = session.user.orgId;

  const { id } = await params;
  const { inv, stage: requestedStage } = await searchParams;
  const inventorySource = inv === "org" ? "org" : "client";

  const [timeZone, now, detail, invoices] = await Promise.all([
    getOrgTimeZone(orgId),
    getEffectiveNow(),
    loadDashboardJobDetailCore(orgId, id, inventorySource),
    listJobInvoices(orgId, id),
  ]);

  if (!detail) notFound();

  const {
    job,
    companies,
    locations,
    inventoryLines,
    pickerItems,
    fleetAssignments,
    assignableFleet,
    crewAssignments,
    crewCandidates,
    leadCandidates,
  } = detail;

  const stageInput: StageInput = {
    status: job.status,
    loadInStart: job.loadInStart,
    loadOutStart: job.loadOutStart,
    loadOutEnd: job.loadOutEnd,
    lines: inventoryLines,
    vehicleCount: fleetAssignments.length,
    crewPhases: crewAssignments.map((a) => a.phase),
    now,
  };
  const stage = parseJobStage(requestedStage) ?? currentJobStage(stageInput);
  const counts = countPieces(inventoryLines);
  const situation = jobSituation(stageInput);
  const missing = missingAssignments(stageInput);
  const overdue = returnsOverdue(stageInput);
  const cancelled = job.status === "cancelled";

  const [cancellation, documents, returns, fileUploadMessage, photoUploadMessage] =
    await Promise.all([
      cancelled ? getJobCancellation(orgId, id) : null,
      stage === "plan" ? listJobDocuments(orgId, id) : [],
      stage === "strike" ? listJobReturnCheckinLines(orgId, id) : [],
      fileUploadDisabledMessageForRequest(),
      photoUploadDisabledMessageForRequest(),
    ]);

  const leadLabel = leadCandidates.find(
    (c) => c.userId === job.jobLeadUserId
  )?.label;
  const companyName =
    companies.find((c) => c.id === job.clientCompanyId)?.name ?? "Client";
  const nextDate = strikeStarted(stageInput)
    ? { label: "Load-out", at: job.loadOutStart }
    : { label: "Load-in", at: job.loadInStart };

  const tabDetail: Record<JobStage, string> = {
    plan:
      missing.items.length > 0
        ? `${missing.items.length} needed`
        : crewAssignments.length > 0
          ? `${crewAssignments.length} crew`
          : "No crew",
    truck:
      counts.assigned > 0
        ? `${counts.loaded} of ${counts.assigned}`
        : "No items",
    strike:
      counts.loaded === 0
        ? "Nothing out"
        : counts.out > 0
          ? `${counts.out} ${strikeStarted(stageInput) ? "out" : "to return"}`
          : "All in",
    billing:
      invoices.length === 0
        ? "None yet"
        : `${invoices.length} invoice${invoices.length === 1 ? "" : "s"}`,
  };
  const tabAlert: Partial<Record<JobStage, string>> = {
    plan: missing.urgent ? "needs a truck or crew" : undefined,
    strike: overdue ? "items still out" : undefined,
  };

  return (
    <div className="space-y-8">
      <KeepStageInUrl stage={stage} />
      <div>
        <Link href="/dashboard/jobs" className="lp-link-quiet">
          ← Jobs
        </Link>
        <div className="mt-2 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="lp-page-title">{job.name}</h1>
              <StatusBadge status={job.status} kind="job" />
            </div>
            <p className="lp-page-sub">
              {companyName}
              {nextDate.at
                ? `. ${nextDate.label} ${formatJobDateTime(nextDate.at, timeZone)}`
                : ". No dates yet"}
              {leadLabel ? `. Lead ${leadLabel}` : null}
              {job.quoteId ? (
                <>
                  .{" "}
                  <Link
                    href={`/dashboard/quotes/${job.quoteId}`}
                    className="underline underline-offset-2"
                  >
                    Linked quote
                  </Link>
                </>
              ) : null}
            </p>
          </div>
          <div className="shrink-0">
            <JobMoreMenu
              href={`/dashboard/jobs/${job.id}`}
              duplicate={{
                jobId: job.id,
                defaultLoadInStart: toDateTimeLocalValue(job.loadInStart, timeZone),
                defaultLoadInEnd: toDateTimeLocalValue(job.loadInEnd, timeZone),
                defaultLoadOutStart: toDateTimeLocalValue(job.loadOutStart, timeZone),
                defaultLoadOutEnd: toDateTimeLocalValue(job.loadOutEnd, timeZone),
              }}
            />
          </div>
        </div>
        {situation ? (
          <p
            className="lp-job-now"
            data-problem={situation.problem || undefined}
          >
            {situation.text}
          </p>
        ) : null}
      </div>

      {job.status === "draft" ? (
        <div className="lp-job-notice">
          <p>
            <strong className="text-[var(--ink)]">
              This job is waiting for your answer.
            </strong>{" "}
            Accept it to hold its items and truck. Deny it if you won’t take it.
          </p>
          <div className="flex items-center gap-2">
            <form action={denyDraftJob}>
              <input type="hidden" name="id" value={job.id} />
              <ConfirmSubmitButton
                message="Deny this client job request? They will see it as denied."
                variant="outline"
              >
                Deny
              </ConfirmSubmitButton>
            </form>
            <form action={acceptDraftJob}>
              <input type="hidden" name="id" value={job.id} />
              <Button type="submit">Accept request</Button>
            </form>
          </div>
        </div>
      ) : null}
      {job.status === "denied" ? (
        <p className="lp-job-notice">
          You denied this request. It won’t move to upcoming.
        </p>
      ) : null}
      {cancelled ? (
        <div className="lp-job-notice">
          <p className="whitespace-pre-wrap">
            Cancelled
            {cancellation
              ? ` ${formatJobDateTime(cancellation.cancelledAt, timeZone)}`
              : ""}
            .{cancellation?.reason ? ` Reason: ${cancellation.reason}` : ""}
            {"\n"}
            It holds no items or trucks and can’t be reopened. Use More, then
            Duplicate job, to run it again.
          </p>
        </div>
      ) : null}

      <UnderlineTabs
        label="Job stage"
        tabs={JOB_STAGES.map((s) => ({
          id: s,
          href: `/dashboard/jobs/${job.id}?stage=${s}`,
          label: JOB_STAGE_LABELS[s],
          detail: tabDetail[s],
          active: s === stage,
          alert: tabAlert[s],
        }))}
      />

      {stage === "plan" ? (
        <div className="grid gap-x-12 gap-y-10 lg:grid-cols-2">
          <div className="lp-job-stack">
            <JobFleetPanel
              jobId={job.id}
              fleetAssignments={fleetAssignments}
              assignableFleet={assignableFleet}
              canAssign={!cancelled}
            />
            <JobCrewPanel
              jobId={job.id}
              crewAssignments={crewAssignments}
              canAssign={!cancelled}
              addAssignmentForm={
                <form action={addJobAssignment} className="space-y-2">
                  <input type="hidden" name="jobId" value={job.id} />
                  {crewCandidates.length === 0 ? (
                    <p className="text-sm text-[var(--ink-2)]">
                      No staff members available. Invite or mark users as Staff on
                      the Team page.
                    </p>
                  ) : (
                    <>
                      <label className="block text-sm text-[var(--ink-2)]">
                        Person
                        <select
                          name="userId"
                          required
                          className="mt-1 w-full rounded border border-[var(--line)] bg-white px-3 py-2 text-sm"
                        >
                          <option value="">Select…</option>
                          {crewCandidates.map((c) => (
                            <option key={c.userId} value={c.userId}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="block text-sm text-[var(--ink-2)]">
                          Phase
                          <select
                            name="phase"
                            required
                            className="mt-1 w-full rounded border border-[var(--line)] bg-white px-3 py-2 text-sm"
                            defaultValue="LoadIn"
                          >
                            {ASSIGNMENT_PHASES.map((p) => (
                              <option key={p} value={p}>
                                {assignmentPhaseLabel(p)}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="block text-sm text-[var(--ink-2)]">
                          Role
                          <select
                            name="assignedRole"
                            required
                            className="mt-1 w-full rounded border border-[var(--line)] bg-white px-3 py-2 text-sm"
                            defaultValue="Laborer"
                          >
                            {ASSIGNMENT_ROLES.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>
                      <Button type="submit">Assign crew</Button>
                    </>
                  )}
                </form>
              }
            />
            <JobItemsPanel
              jobId={job.id}
              lines={inventoryLines}
              source={inventorySource}
              pickerItems={pickerItems}
              readOnly={cancelled}
            />
          </div>
          <div className="lp-job-stack">
            <JobPanel id="job-summary" title="Dates and contact">
              <div className="pt-4">
                <JobSummaryEditor
                  timeZone={timeZone}
                  job={{
                    id: job.id,
                    name: job.name,
                    clientCompanyId: job.clientCompanyId,
                    status: job.status,
                    clientPocName: job.clientPocName,
                    clientPocPhone: job.clientPocPhone,
                    jobLeadUserId: job.jobLeadUserId,
                    notes: job.notes,
                  }}
                  companies={companies}
                  leadCandidates={leadCandidates}
                  windows={{
                    jobStart: toDateTimeLocalValue(job.jobStart, timeZone),
                    jobEnd: toDateTimeLocalValue(job.jobEnd, timeZone),
                    loadInStart: toDateTimeLocalValue(job.loadInStart, timeZone),
                    loadInEnd: toDateTimeLocalValue(job.loadInEnd, timeZone),
                    loadOutStart: toDateTimeLocalValue(job.loadOutStart, timeZone),
                    loadOutEnd: toDateTimeLocalValue(job.loadOutEnd, timeZone),
                  }}
                />
              </div>
            </JobPanel>
            <JobPanel id="job-locations" title="Locations">
              {locations.length === 0 ? (
                <p className="lp-rows-empty">No locations yet.</p>
              ) : (
                <div>
                  {locations.map((loc) => (
                    <JobLocationRow key={loc.id} jobId={job.id} location={loc} />
                  ))}
                </div>
              )}

              {locations.length < 5 ? (
                <CollapsibleAdd label="Add location">
                  <form action={addJobLocation} className="space-y-2">
                    <input type="hidden" name="jobId" value={job.id} />
                    <input
                      name="label"
                      required
                      placeholder="Label (e.g. Warehouse)"
                      className="w-full border border-neutral-200 rounded px-3 py-2 text-sm"
                    />
                    <input
                      name="address"
                      required
                      placeholder="Address"
                      className="w-full border border-neutral-200 rounded px-3 py-2 text-sm"
                    />
                    <Button type="submit">Add location</Button>
                  </form>
                </CollapsibleAdd>
              ) : (
                <p className="text-sm text-neutral-500">Maximum of 5 locations.</p>
              )}
            </JobPanel>
            <JobPanel id="job-requirements" title="Venue requirements">
              <div className="pt-4">
                <JobRequirementsEditor
                  job={{
                    id: job.id,
                    coiRequired: job.coiRequired,
                    coiReceived: job.coiReceived,
                    deliveryType: job.deliveryType as JobDeliveryType | null,
                    boothOrRoom: job.boothOrRoom,
                    venueLogisticsNotes: job.venueLogisticsNotes,
                  }}
                />
              </div>
            </JobPanel>
            <JobPanel id="job-documents" title="Documents">
              <div className="pt-4">
                <JobDocuments
                  jobId={job.id}
                  documents={documents}
                  canUpload={canUploadDocuments(session.user)}
                  storageConfigured={isStorageConfigured()}
                  storageDisabledMessage={fileUploadMessage}
                  currentUserId={session.user.id}
                  viewer={session.user}
                />
              </div>
            </JobPanel>
          </div>
        </div>
      ) : null}

      {stage === "truck" ? (
        <JobTruckStage
          jobId={job.id}
          lines={inventoryLines}
          vehicles={fleetAssignments}
          readOnly={cancelled}
        />
      ) : null}

      {stage === "strike" ? (
        <JobStrikeStage
          jobId={job.id}
          lines={inventoryLines}
          returns={returns}
          started={strikeStarted(stageInput)}
          overdue={overdue}
          loadOutStart={job.loadOutStart}
          timeZone={timeZone}
          storageConfigured={isStorageConfigured()}
          photoDisabledMessage={photoUploadMessage}
        />
      ) : null}

      {stage === "billing" ? (
        <JobBillingStage
          orgId={orgId}
          jobId={job.id}
          quoteId={job.quoteId}
          invoices={invoices}
          crew={crewAssignments}
          lines={inventoryLines}
        />
      ) : null}

      {stage === "plan" ? (
        <div className="space-y-3 pt-4">
          {isLockingStatus(job.status) ? (
            <CancelJobForm jobId={job.id} unitsOut={counts.out} />
          ) : null}
          <DeleteJobForm jobId={job.id} jobName={job.name} />
        </div>
      ) : null}
    </div>
  );
}
