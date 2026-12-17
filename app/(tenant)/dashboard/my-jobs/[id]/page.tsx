import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import {
  canUpdateQuantityLoaded,
  canViewMyJobs,
} from "@/lib/auth/permissions";
import { updateQuantityLoaded } from "@/lib/actions/job-inventory";
import { getMyJob, listMyJobInventory } from "@/lib/actions/my-jobs";
import { withOrgQuery } from "@/lib/db";
import {
  clientInventoryItems,
  inventoryItems,
  type ClientInventoryItem,
  type InventoryItem,
} from "@/lib/db/schema";
import { getSessionStaffTags, requireSession } from "@/lib/org/context";
import { formatJobDateTime } from "@/lib/format/date";
import { JobDocuments } from "@/components/jobs/job-documents";
import { CrewSelfRemoveForms } from "@/components/my-jobs/crew-self-remove";
import { Button } from "@/components/ui/button";
import { listJobDocuments } from "@/lib/actions/documents";
import { canUploadJobDocuments } from "@/lib/auth/document-permissions";
import { isStorageConfigured } from "@/lib/storage/r2";
import { fileUploadDisabledMessageForRequest } from "@/lib/storage/upload-notice";
import { assignmentPhaseLabel } from "@/lib/format/assignment";

function fmt(d: Date | null | undefined): string {
  return formatJobDateTime(d);
}

export default async function MyJobDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireSession();
  if (!canViewMyJobs(session.user)) redirect("/dashboard/my-jobs");

  const { id } = await params;
  const [job, tags, fileUploadDisabledMessage] = await Promise.all([
    getMyJob(session.user.orgId, id),
    getSessionStaffTags(session),
    fileUploadDisabledMessageForRequest(),
  ]);
  if (!job) notFound();

  const [lines, clientItems, orgItems, jobDocuments] = await Promise.all([
    listMyJobInventory(session.user.orgId, id),
    withOrgQuery<ClientInventoryItem[]>(session.user.orgId, (database) =>
      database
        .select()
        .from(clientInventoryItems)
        .where(eq(clientInventoryItems.orgId, session.user.orgId))
    ),
    withOrgQuery<InventoryItem[]>(session.user.orgId, (database) =>
      database
        .select()
        .from(inventoryItems)
        .where(eq(inventoryItems.orgId, session.user.orgId))
    ),
    listJobDocuments(session.user.orgId, id),
  ]);

  const canEditLoaded = canUpdateQuantityLoaded(session.user, tags);
  const clientById = new Map(clientItems.map((i) => [i.id, i]));
  const orgById = new Map(orgItems.map((i) => [i.id, i]));

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <Link
          href="/dashboard/my-jobs"
          className="text-sm text-neutral-500 hover:text-neutral-800"
        >
          ← My Jobs
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-3 mt-2">
          <div>
            <h1 className="text-2xl font-semibold mb-1">{job.name}</h1>
            <p className="text-sm text-neutral-500">
              {job.clientCompanyName} ·{" "}
              <span className="capitalize">{job.status}</span>
            </p>
            <p className="text-sm text-neutral-600 mt-1">
              Your assignment:{" "}
              {job.myPhases
                .map(
                  (p, i) =>
                    `${assignmentPhaseLabel(p)} (${job.myRoles[i] ?? "—"})`
                )
                .join(" · ")}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <Button asChild variant="outline">
              <Link href={`/dashboard/my-jobs/${job.id}/print`}>
                Print run sheet
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={`/dashboard/my-jobs/${job.id}/pull-list`}>
                Print pull list
              </Link>
            </Button>
          </div>
        </div>
      </div>

      <section className="border rounded p-4 space-y-2 text-sm">
        <h2 className="font-medium">Windows</h2>
        <p>
          Job: {fmt(job.jobStart)} → {fmt(job.jobEnd)}
        </p>
        <p>
          Load-in: {fmt(job.loadInStart)} → {fmt(job.loadInEnd)}
        </p>
        <p>
          Load-out: {fmt(job.loadOutStart)} → {fmt(job.loadOutEnd)}
        </p>
        {job.notes ? (
          <p className="text-neutral-600 pt-2 border-t">Notes: {job.notes}</p>
        ) : null}
      </section>

      <section className="border rounded p-4 space-y-3">
        <h2 className="font-medium text-sm">Inventory</h2>
        {lines.length === 0 ? (
          <p className="text-sm text-neutral-500">No inventory on this job.</p>
        ) : (
          <ul className="space-y-3">
            {lines.map((line) => {
              const name =
                line.itemType === "client" && line.clientItemId
                  ? clientById.get(line.clientItemId)?.name
                  : line.orgItemId
                    ? orgById.get(line.orgItemId)?.name
                    : null;
              return (
                <li key={line.id} className="border rounded p-3 space-y-2">
                  <p className="text-sm font-medium">
                    {name ?? "Item"}{" "}
                    <span className="text-neutral-500 font-normal">
                      ({line.itemType})
                    </span>
                  </p>
                  <p className="text-xs text-neutral-500">
                    Loaded {line.quantityLoaded} / assigned{" "}
                    {line.quantityAssigned}
                  </p>
                  {canEditLoaded ? (
                    <form
                      action={updateQuantityLoaded}
                      className="flex gap-2 items-end"
                    >
                      <input type="hidden" name="id" value={line.id} />
                      <input type="hidden" name="jobId" value={job.id} />
                      <label className="text-sm text-neutral-600">
                        Loaded qty
                        <input
                          name="quantityLoaded"
                          type="number"
                          min={0}
                          max={line.quantityAssigned}
                          required
                          defaultValue={line.quantityLoaded}
                          className="mt-1 w-28 border rounded px-3 py-2 text-sm"
                        />
                      </label>
                      <Button type="submit" variant="outline" className="h-[42px]">
                        Save
                      </Button>
                    </form>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="border rounded p-4 space-y-3">
        <h2 className="font-medium text-sm">Photos & documents</h2>
        <p className="text-sm text-neutral-600">
          Upload proof of delivery or site damage photos for this job.
        </p>
        <JobDocuments
          jobId={job.id}
          documents={jobDocuments}
          canUpload={canUploadJobDocuments(session.user, true)}
          storageConfigured={isStorageConfigured()}
          storageDisabledMessage={fileUploadDisabledMessage}
          currentUserId={session.user.id}
          viewer={session.user}
          uploadHeading="Upload photo"
          uploadFileLabel="Photo (camera or gallery)"
        />
      </section>

      <CrewSelfRemoveForms jobId={id} rows={job.myAssignmentRows} />
    </div>
  );
}
