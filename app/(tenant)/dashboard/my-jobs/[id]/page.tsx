import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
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
  jobLocations,
  type ClientInventoryItem,
  type InventoryItem,
  type JobLocation,
} from "@/lib/db/schema";
import { getSessionStaffTags, requireSession } from "@/lib/org/context";
import { getOrgTimeZone } from "@/lib/org/time-zone";
import { formatJobDateTime } from "@/lib/format/date";
import { JobDocuments } from "@/components/jobs/job-documents";
import { CrewSelfRemoveForms } from "@/components/my-jobs/crew-self-remove";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { SurfaceCard } from "@/components/ui/surface-card";
import { listJobDocuments } from "@/lib/actions/documents";
import { canUploadJobDocuments } from "@/lib/auth/document-permissions";
import { isStorageConfigured } from "@/lib/storage/r2";
import { fileUploadDisabledMessageForRequest } from "@/lib/storage/upload-notice";
import {
  assignmentPhaseLabel,
  assignmentRoleLabel,
} from "@/lib/format/assignment";

function mapsHref(address: string): string {
  return `https://maps.google.com/?q=${encodeURIComponent(address)}`;
}

function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

function WindowRange({
  start,
  end,
  timeZone,
}: {
  start: Date | null;
  end: Date | null;
  timeZone: string;
}) {
  if (!start && !end) return <>—</>;
  return (
    <div className="space-y-0.5">
      <div>{formatJobDateTime(start, timeZone)}</div>
      {end ? (
        <div className="app-table-meta">to {formatJobDateTime(end, timeZone)}</div>
      ) : null}
    </div>
  );
}

export default async function MyJobDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireSession();
  if (!canViewMyJobs(session.user)) redirect("/dashboard/my-jobs");

  const { id } = await params;
  const [timeZone, job, tags, fileUploadDisabledMessage] = await Promise.all([
    getOrgTimeZone(session.user.orgId),
    getMyJob(session.user.orgId, id),
    getSessionStaffTags(session),
    fileUploadDisabledMessageForRequest(),
  ]);
  if (!job) notFound();

  const [lines, clientItems, orgItems, jobDocuments, locations] =
    await Promise.all([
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
      withOrgQuery<JobLocation[]>(session.user.orgId, (database) =>
        database
          .select()
          .from(jobLocations)
          .where(
            and(
              eq(jobLocations.jobId, id),
              eq(jobLocations.orgId, session.user.orgId)
            )
          )
          .orderBy(asc(jobLocations.sortOrder))
      ),
    ]);

  const cancelled = job.status === "cancelled";
  const canEditLoaded =
    !cancelled && canUpdateQuantityLoaded(session.user, tags);
  const clientById = new Map(clientItems.map((i) => [i.id, i]));
  const orgById = new Map(orgItems.map((i) => [i.id, i]));
  const assignmentLine = job.myAssignmentRows
    .map(
      (row) =>
        `${assignmentPhaseLabel(row.phase)} · ${assignmentRoleLabel(row.assignedRole)}`
    )
    .join(" · ");

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <Link href="/dashboard/my-jobs" className="lp-link-quiet">
          ← My Jobs
        </Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="lp-page-title">{job.name}</h1>
              <StatusBadge status={job.status} kind="job" />
            </div>
            <p className="lp-page-sub">
              {job.clientCompanyName}
              {assignmentLine ? ` · ${assignmentLine}` : null}
            </p>
          </div>
          <div className="flex w-full min-w-0 max-w-full flex-wrap gap-2 sm:w-auto">
            <Button asChild variant="outline" size="sm">
              <Link href={`/dashboard/my-jobs/${job.id}/print`}>
                Print run sheet
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href={`/dashboard/my-jobs/${job.id}/pull-list`}>
                Print pull list
              </Link>
            </Button>
          </div>
        </div>
      </div>

      {cancelled ? (
        <p className="rounded-md border border-neutral-200 bg-neutral-50 px-3 py-3 text-sm text-neutral-800">
          This job was cancelled. You’re not needed for it.
        </p>
      ) : null}

      <SurfaceCard className="space-y-3 p-4">
        <h2 className="app-section-label">When</h2>
        <dl className="grid gap-2 text-[13.5px] sm:grid-cols-2">
          <div>
            <dt className="app-table-meta">Job</dt>
            <dd className="text-[var(--ink)]">
              <WindowRange
                start={job.jobStart}
                end={job.jobEnd}
                timeZone={timeZone}
              />
            </dd>
          </div>
          <div>
            <dt className="app-table-meta">Load-in</dt>
            <dd className="text-[var(--ink)]">
              <WindowRange
                start={job.loadInStart}
                end={job.loadInEnd}
                timeZone={timeZone}
              />
            </dd>
          </div>
          <div>
            <dt className="app-table-meta">Load-out</dt>
            <dd className="text-[var(--ink)]">
              <WindowRange
                start={job.loadOutStart}
                end={job.loadOutEnd}
                timeZone={timeZone}
              />
            </dd>
          </div>
        </dl>
        {(job.clientPocName || job.clientPocPhone) && (
          <p className="text-[13.5px] text-[var(--ink-2)]">
            On-site contact:{" "}
            {job.clientPocName ? (
              <span className="text-[var(--ink)]">{job.clientPocName}</span>
            ) : null}
            {job.clientPocName && job.clientPocPhone ? " · " : null}
            {job.clientPocPhone ? (
              <a href={telHref(job.clientPocPhone)} className="lp-link-quiet">
                {job.clientPocPhone}
              </a>
            ) : null}
          </p>
        )}
        {job.boothOrRoom ? (
          <p className="text-[13.5px] text-[var(--ink)]">
            <span className="app-table-meta">Booth / room · </span>
            {job.boothOrRoom}
          </p>
        ) : null}
        {job.venueLogisticsNotes ? (
          <p className="whitespace-pre-wrap text-[13.5px] text-[var(--ink-2)]">
            {job.venueLogisticsNotes}
          </p>
        ) : null}
      </SurfaceCard>

      <SurfaceCard className="space-y-3 p-4">
        <h2 className="app-section-label">
          Where
          {locations.length > 0 ? (
            <>
              {" "}
              <span className="lp-section-meta">{locations.length}</span>
            </>
          ) : null}
        </h2>
        {locations.length === 0 ? (
          <p className="app-table-meta">No locations on this job.</p>
        ) : (
          <ul className="space-y-2">
            {locations.map((loc) => (
              <li key={loc.id} className="min-w-0">
                <p className="text-[13.5px] font-medium text-[var(--ink)]">
                  {loc.label}
                </p>
                <a
                  href={mapsHref(loc.address)}
                  className="app-table-meta break-words hover:underline"
                  target="_blank"
                  rel="noreferrer"
                >
                  {loc.address}
                </a>
              </li>
            ))}
          </ul>
        )}
      </SurfaceCard>

      <SurfaceCard className="space-y-3 p-4">
        <h2 className="app-section-label">
          Inventory
          {lines.length > 0 ? (
            <>
              {" "}
              <span className="lp-section-meta">{lines.length}</span>
            </>
          ) : null}
        </h2>
        {lines.length === 0 ? (
          <p className="app-table-meta">No inventory on this job.</p>
        ) : (
          <ul className="divide-y divide-[var(--line)]">
            {lines.map((line) => {
              const name =
                line.itemType === "client" && line.clientItemId
                  ? clientById.get(line.clientItemId)?.name
                  : line.orgItemId
                    ? orgById.get(line.orgItemId)?.name
                    : null;
              return (
                <li key={line.id} className="space-y-2 py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-[13.5px] font-medium text-[var(--ink)]">
                      {name ?? "Item"}
                    </p>
                    <p className="app-table-meta tabular-nums">
                      Loaded {line.quantityLoaded} / {line.quantityAssigned}
                    </p>
                  </div>
                  {canEditLoaded ? (
                    <form
                      action={updateQuantityLoaded}
                      className="flex flex-wrap items-end gap-2"
                    >
                      <input type="hidden" name="id" value={line.id} />
                      <input type="hidden" name="jobId" value={job.id} />
                      <label className="app-table-meta block">
                        Loaded qty
                        <input
                          name="quantityLoaded"
                          type="number"
                          min={0}
                          max={line.quantityAssigned}
                          required
                          defaultValue={line.quantityLoaded}
                          className="mt-1 block w-28 rounded border border-[var(--line)] px-3 py-2 text-base text-[var(--ink)]"
                        />
                      </label>
                      <Button type="submit" variant="outline" size="sm">
                        Save
                      </Button>
                    </form>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </SurfaceCard>

      <SurfaceCard className="space-y-3 p-4">
        <h2 className="app-section-label">Photos & documents</h2>
        <p className="app-table-meta">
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
      </SurfaceCard>

      {cancelled ? null : (
        <CrewSelfRemoveForms jobId={id} rows={job.myAssignmentRows} />
      )}
    </div>
  );
}
