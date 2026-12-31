import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { JobDocuments } from "@/components/jobs/job-documents";
import { JobMoreMenu } from "@/components/jobs/job-more-menu";
import { JobStrikeStage } from "@/components/jobs/job-strike-stage";
import { JobTruckStage } from "@/components/jobs/job-truck-stage";
import { KeepStageInUrl } from "@/components/jobs/keep-stage-in-url";
import { JobPanel } from "@/components/jobs/job-panel";
import { CrewJobDetails } from "@/components/my-jobs/crew-job-details";
import { CrewSelfRemoveForms } from "@/components/my-jobs/crew-self-remove";
import { StatusBadge } from "@/components/ui/status-badge";
import { UnderlineTabs } from "@/components/ui/underline-tabs";
import { listJobDocuments } from "@/lib/actions/documents";
import { listJobReturnCheckinLines } from "@/lib/actions/job-return-checkin";
import { loadMyJobDetail } from "@/lib/actions/my-jobs";
import { canUploadJobDocuments } from "@/lib/auth/document-permissions";
import { canUpdateQuantityLoaded, canViewMyJobs } from "@/lib/auth/permissions";
import {
  CREW_STAGE_LABELS,
  CREW_STAGES,
  crewSituation,
  currentCrewStage,
  parseCrewStage,
  type CrewStage,
} from "@/lib/jobs/crew-stages";
import {
  countPieces,
  returnsOverdue,
  strikeStarted,
  type StageInput,
} from "@/lib/jobs/stages";
import { getSessionStaffTags, requireSession } from "@/lib/org/context";
import { getOrgTimeZone } from "@/lib/org/time-zone";
import { isStorageConfigured } from "@/lib/storage/r2";
import {
  fileUploadDisabledMessageForRequest,
  photoUploadDisabledMessageForRequest,
} from "@/lib/storage/upload-notice";
import { getEffectiveNow } from "@/lib/time/effective-now";

export default async function MyJobDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ stage?: string }>;
}) {
  const session = await requireSession();
  if (!canViewMyJobs(session.user)) redirect("/dashboard/my-jobs");
  const orgId = session.user.orgId;

  const [{ id }, { stage: requestedStage }] = await Promise.all([
    params,
    searchParams,
  ]);
  const [timeZone, now, detail, tags] = await Promise.all([
    getOrgTimeZone(orgId),
    getEffectiveNow(),
    loadMyJobDetail(orgId, id),
    getSessionStaffTags(session),
  ]);
  if (!detail) notFound();
  const { job, lines, locations, vehicles } = detail;

  const cancelled = job.status === "cancelled";
  const canCount = canUpdateQuantityLoaded(session.user, tags);
  const stageInput: StageInput = {
    status: job.status,
    loadInStart: job.loadInStart,
    loadOutStart: job.loadOutStart,
    loadOutEnd: job.loadOutEnd,
    lines,
    vehicleCount: vehicles.length,
    crewPhases: job.myPhases,
    now,
  };
  const stage =
    parseCrewStage(requestedStage) ?? currentCrewStage(stageInput, canCount);
  const counts = countPieces(lines);
  const situation = crewSituation(stageInput);
  const started = strikeStarted(stageInput);
  const overdue = returnsOverdue(stageInput);

  const [documents, returns, fileUploadMessage, photoUploadMessage] =
    await Promise.all([
      stage === "details" ? listJobDocuments(orgId, id) : [],
      stage === "returns" ? listJobReturnCheckinLines(orgId, id) : [],
      fileUploadDisabledMessageForRequest(),
      photoUploadDisabledMessageForRequest(),
    ]);

  const tabDetail: Record<CrewStage, string> = {
    details: "When and where",
    load:
      counts.assigned > 0
        ? `${counts.loaded} of ${counts.assigned}`
        : "No items",
    returns:
      counts.loaded === 0
        ? "Nothing out"
        : counts.out > 0
          ? `${counts.out} ${started ? "out" : "to return"}`
          : "All in",
  };

  return (
    <div className="max-w-3xl space-y-8">
      <KeepStageInUrl stage={stage} />
      <div>
        <Link href="/dashboard/my-jobs" className="lp-link-quiet">
          ← My Jobs
        </Link>
        <div className="mt-2 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="lp-page-title">{job.name}</h1>
              <StatusBadge status={job.status} kind="job" />
            </div>
            <p className="lp-page-sub">{job.clientCompanyName}</p>
          </div>
          <div className="shrink-0">
            <JobMoreMenu href={`/dashboard/my-jobs/${job.id}`} />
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

      {cancelled ? (
        <p className="lp-job-notice">
          This job was cancelled. You’re not needed for it.
        </p>
      ) : null}

      <UnderlineTabs
        label="Job stage"
        tabs={CREW_STAGES.map((s) => ({
          id: s,
          href: `/dashboard/my-jobs/${job.id}?stage=${s}`,
          label: CREW_STAGE_LABELS[s],
          detail: tabDetail[s],
          active: s === stage,
          alert: s === "returns" && overdue ? "items still out" : undefined,
        }))}
      />

      {stage === "details" ? (
        <div className="lp-job-stack">
          <CrewJobDetails
            job={job}
            locations={locations}
            vehicles={vehicles}
            timeZone={timeZone}
          />
          <JobPanel id="job-documents" title="Photos and documents">
            <div className="pt-4">
              <JobDocuments
                jobId={job.id}
                documents={documents}
                canUpload={canUploadJobDocuments(session.user, true)}
                storageConfigured={isStorageConfigured()}
                storageDisabledMessage={fileUploadMessage}
                currentUserId={session.user.id}
                viewer={session.user}
                uploadHeading="Add a photo"
                uploadFileLabel="Photo (camera or gallery)"
              />
            </div>
          </JobPanel>
          {cancelled ? null : (
            <CrewSelfRemoveForms jobId={job.id} rows={job.myAssignmentRows} />
          )}
        </div>
      ) : null}

      {stage === "load" ? (
        <JobTruckStage
          jobId={job.id}
          lines={lines}
          vehicles={vehicles}
          readOnly={cancelled || !canCount}
          crew
        />
      ) : null}

      {stage === "returns" ? (
        <JobStrikeStage
          jobId={job.id}
          lines={lines}
          returns={returns}
          started={started}
          overdue={overdue}
          loadOutStart={job.loadOutStart}
          timeZone={timeZone}
          storageConfigured={isStorageConfigured()}
          photoDisabledMessage={photoUploadMessage}
          readOnly={!canCount}
          crew
        />
      ) : null}
    </div>
  );
}
