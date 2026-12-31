import Link from "next/link";
import { notFound } from "next/navigation";
import { JobDocuments } from "@/components/jobs/job-documents";
import { listJobDocuments } from "@/lib/actions/documents";
import { canEditJobRequest, getPortalJob } from "@/lib/actions/portal-jobs";
import { canUploadDocuments } from "@/lib/auth/permissions";
import { requireSession } from "@/lib/org/context";
import { getOrgTimeZone } from "@/lib/org/time-zone";
import { isStorageConfigured } from "@/lib/storage/r2";
import { fileUploadDisabledMessageForRequest } from "@/lib/storage/upload-notice";
import { jobDeliveryTypeLabel } from "@/lib/jobs/requirements";
import { type JobDeliveryType } from "@/lib/db/schema";
import { JobRequestEditor } from "@/components/portal/job-request-editor";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { SurfaceCard } from "@/components/ui/surface-card";

function fmt(d: Date | null | undefined, timeZone: string): string {
  if (!d) return "—";
  return d.toLocaleString(undefined, { timeZone });
}

export default async function PortalJobDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireSession();
  const timeZone = await getOrgTimeZone(session.user.orgId);
  const { id } = await params;
  const job = await getPortalJob(session.user.orgId, id);
  if (!job) notFound();
  const [docs, fileUploadDisabledMessage, canEdit] = await Promise.all([
    listJobDocuments(session.user.orgId, id),
    fileUploadDisabledMessageForRequest(),
    canEditJobRequest(session.user.orgId, id),
  ]);

  const details = (
    <div className="space-y-2">
      <h2 className="lp-section-title">Windows</h2>
      <p>Job: {fmt(job.jobStart, timeZone)} → {fmt(job.jobEnd, timeZone)}</p>
      <p>Load-in: {fmt(job.loadInStart, timeZone)} → {fmt(job.loadInEnd, timeZone)}</p>
      <p>Load-out: {fmt(job.loadOutStart, timeZone)} → {fmt(job.loadOutEnd, timeZone)}</p>
      {(job.clientPocName || job.clientPocPhone) && (
        <p className="pt-2 border-t border-[var(--line)]">
          On-site contact:{" "}
          {[job.clientPocName, job.clientPocPhone].filter(Boolean).join(" · ")}
        </p>
      )}
      {job.notes ? (
        <p className="pt-2 border-t border-[var(--line)] text-[var(--ink-2)]">
          Your notes: {job.notes}
        </p>
      ) : null}
    </div>
  );

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/portal/jobs"
          className="text-sm text-[var(--ink-2)] hover:text-[var(--ink)]"
        >
          ← Jobs
        </Link>
        <div className="mt-2">
          <PageHeader
            title={job.name}
            description={<StatusBadge status={job.status} kind="job" />}
          />
        </div>
      </div>

      {job.status === "draft" ? (
        <p className="text-sm border rounded-lg bg-amber-50 border-amber-200 text-amber-950 px-4 py-3">
          This request is waiting for the team to accept.
          {canEdit ? " You can edit it until they do." : ""}
        </p>
      ) : null}

      {job.status === "denied" ? (
        <p className="text-sm border rounded-lg bg-red-50 border-red-200 text-red-950 px-4 py-3">
          This request was denied. Contact the team if you need a different
          date or scope, then submit a new request.
        </p>
      ) : null}

      {job.status === "cancelled" ? (
        <p className="text-sm border rounded-lg bg-neutral-50 border-neutral-200 text-neutral-800 px-4 py-3">
          This job was cancelled. Contact the team if you have questions, or
          submit a new request.
        </p>
      ) : null}

      <SurfaceCard className="p-4 text-sm">
        {canEdit ? (
          <JobRequestEditor job={job} timeZone={timeZone}>
            {details}
          </JobRequestEditor>
        ) : (
          details
        )}
      </SurfaceCard>

      {(job.coiRequired ||
        job.coiReceived ||
        job.deliveryType ||
        job.boothOrRoom) && (
        <SurfaceCard className="p-4 space-y-2 text-sm">
          <h2 className="lp-section-title">Requirements</h2>
          {job.coiRequired ? (
            <p>
              Certificate of insurance:{" "}
              {job.coiReceived ? "received" : "required — not yet received"}
            </p>
          ) : job.coiReceived ? (
            <p>Certificate of insurance: received</p>
          ) : null}
          {job.deliveryType ? (
            <p>
              Delivery:{" "}
              {jobDeliveryTypeLabel(job.deliveryType as JobDeliveryType)}
            </p>
          ) : null}
          {job.boothOrRoom?.trim() ? (
            <p>Booth / room: {job.boothOrRoom.trim()}</p>
          ) : null}
        </SurfaceCard>
      )}

      <SurfaceCard className="p-4 space-y-3">
        <h2 className="lp-section-title">Documents</h2>
        <JobDocuments
          jobId={job.id}
          documents={docs}
          canUpload={canUploadDocuments(session.user)}
          storageConfigured={isStorageConfigured()}
          storageDisabledMessage={fileUploadDisabledMessage}
          currentUserId={session.user.id}
          viewer={session.user}
        />
      </SurfaceCard>
    </div>
  );
}
