import Link from "next/link";
import { notFound } from "next/navigation";
import { JobDocuments } from "@/components/jobs/job-documents";
import { listJobDocuments } from "@/lib/actions/documents";
import { getPortalJob } from "@/lib/actions/portal-jobs";
import { canUploadDocuments } from "@/lib/auth/permissions";
import { requireSession } from "@/lib/org/context";
import { isStorageConfigured } from "@/lib/storage/r2";
import { fileUploadDisabledMessageForRequest } from "@/lib/storage/upload-notice";
import { jobDeliveryTypeLabel } from "@/lib/jobs/requirements";
import { type JobDeliveryType } from "@/lib/db/schema";
import { BUSINESS_TIME_ZONE } from "@/lib/time/zone";

function fmt(d: Date | null | undefined): string {
  if (!d) return "—";
  return d.toLocaleString(undefined, { timeZone: BUSINESS_TIME_ZONE });
}

export default async function PortalJobDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireSession();
  const { id } = await params;
  const job = await getPortalJob(session.user.orgId, id);
  if (!job) notFound();
  const [docs, fileUploadDisabledMessage] = await Promise.all([
    listJobDocuments(session.user.orgId, id),
    fileUploadDisabledMessageForRequest(),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/portal/jobs"
          className="text-sm text-neutral-500 hover:text-neutral-800"
        >
          ← Jobs
        </Link>
        <h1 className="text-2xl font-semibold mt-2 mb-1">{job.name}</h1>
        <p className="text-sm text-neutral-500 capitalize">{job.status}</p>
      </div>

      {job.status === "draft" ? (
        <p className="text-sm border rounded-lg bg-amber-50 border-amber-200 text-amber-950 px-4 py-3">
          This request is waiting for the team to accept. You cannot edit it.
        </p>
      ) : null}

      {job.status === "denied" ? (
        <p className="text-sm border rounded-lg bg-red-50 border-red-200 text-red-950 px-4 py-3">
          This request was denied. Contact the team if you need a different
          date or scope, then submit a new request.
        </p>
      ) : null}

      <section className="border rounded-lg bg-white p-4 space-y-2 text-sm">
        <h2 className="font-medium">Windows</h2>
        <p>Job: {fmt(job.jobStart)} → {fmt(job.jobEnd)}</p>
        <p>Load-in: {fmt(job.loadInStart)} → {fmt(job.loadInEnd)}</p>
        <p>Load-out: {fmt(job.loadOutStart)} → {fmt(job.loadOutEnd)}</p>
        {(job.clientPocName || job.clientPocPhone) && (
          <p className="pt-2 border-t">
            On-site contact:{" "}
            {[job.clientPocName, job.clientPocPhone].filter(Boolean).join(" · ")}
          </p>
        )}
        {job.notes ? (
          <p className="pt-2 border-t text-neutral-700">Notes: {job.notes}</p>
        ) : null}
      </section>

      {(job.coiRequired ||
        job.coiReceived ||
        job.deliveryType ||
        job.boothOrRoom) && (
        <section className="border rounded-lg bg-white p-4 space-y-2 text-sm">
          <h2 className="font-medium">Requirements</h2>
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
        </section>
      )}

      <section className="border rounded-lg bg-white p-4 space-y-3">
        <h2 className="font-medium text-sm">Documents</h2>
        <JobDocuments
          jobId={job.id}
          documents={docs}
          canUpload={canUploadDocuments(session.user)}
          storageConfigured={isStorageConfigured()}
          storageDisabledMessage={fileUploadDisabledMessage}
          currentUserId={session.user.id}
          viewer={session.user}
        />
      </section>
    </div>
  );
}
