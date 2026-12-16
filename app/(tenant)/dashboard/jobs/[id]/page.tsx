import { JobProgress } from "@/components/jobs/job-progress";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { InventorySourceToggle } from "@/components/jobs/inventory-source-toggle";
import { CollapsibleAdd } from "@/components/jobs/collapsible-add";
import { JobDocuments } from "@/components/jobs/job-documents";
import { JobInventoryLineRow } from "@/components/jobs/job-inventory-line-row";
import { JobLocationRow } from "@/components/jobs/job-location-row";
import { JobPanel } from "@/components/jobs/job-panel";
import { QuietRemove } from "@/components/jobs/quiet-remove";
import { JobRequirementsEditor } from "@/components/jobs/job-requirements-editor";
import { JobSummaryEditor } from "@/components/jobs/job-summary-editor";
import { Button } from "@/components/ui/button";
import { createInvoiceFromJob } from "@/lib/actions/invoices";
import { canManageCommercial, canManageJobs, canUploadDocuments } from "@/lib/auth/permissions";
import {
  addJobInventoryLine,
  listAssignableClientInventory,
  listAssignableOrgInventory,
  listJobInventoryLines,
} from "@/lib/actions/job-inventory";
import {
  assignFleetToJob,
  listAssignableFleetVehicles,
  listJobFleetAssignments,
  unassignFleetFromJob,
} from "@/lib/actions/job-fleet";
import {
  addJobAssignment,
  deleteJobAssignment,
  listCrewCandidates,
  listJobAssignments,
} from "@/lib/actions/job-crew";
import { listJobDocuments } from "@/lib/actions/documents";
import {
  acceptDraftJob,
  denyDraftJob,
  deleteJob,
  getJob,
  listJobClientCompanies,
  listJobLeadCandidates,
} from "@/lib/actions/jobs";
import {
  addJobLocation,
  listJobLocations,
} from "@/lib/actions/job-locations";
import {
  ASSIGNMENT_PHASES,
  ASSIGNMENT_ROLES,
  type JobDeliveryType,
} from "@/lib/db/schema";
import { evaluateAutoReady } from "@/lib/jobs/auto-ready";
import { requireSession } from "@/lib/org/context";
import { isStorageConfigured } from "@/lib/storage/r2";
import { ConfirmSubmitButton } from "@/components/ui/confirm-submit-button";
import { StatusBadge } from "@/components/ui/status-badge";
import { DuplicateJobModal } from "@/components/jobs/duplicate-job-modal";
import { JobReturnCheckin } from "@/components/jobs/job-return-checkin";
import { listJobReturnCheckinLines } from "@/lib/actions/job-return-checkin";
import { toDateTimeLocalValue } from "@/lib/time/zone";

/** Prefill datetime-local inputs in New York time, matching how they're read back. */
function toLocalInputValue(d: Date | null | undefined): string {
  return toDateTimeLocalValue(d);
}

export default async function JobDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ inv?: string }>;
}) {
  const session = await requireSession();
  if (!canManageJobs(session.user)) redirect("/dashboard");

  const { id } = await params;
  const { inv } = await searchParams;
  const inventorySource = inv === "org" ? "org" : "client";

  const job = await getJob(session.user.orgId, id);
  if (!job) notFound();

  const [
    companies,
    locations,
    inventoryLines,
    clientItems,
    orgItems,
    fleetAssignments,
    assignableFleet,
    crewAssignments,
    crewCandidates,
    leadCandidates,
    jobDocuments,
  ] = await Promise.all([
    listJobClientCompanies(session.user.orgId),
    listJobLocations(session.user.orgId, id),
    listJobInventoryLines(session.user.orgId, id),
    listAssignableClientInventory(session.user.orgId, job.clientCompanyId),
    listAssignableOrgInventory(session.user.orgId),
    listJobFleetAssignments(session.user.orgId, id),
    listAssignableFleetVehicles(session.user.orgId, id),
    listJobAssignments(session.user.orgId, id),
    listCrewCandidates(session.user.orgId, id),
    listJobLeadCandidates(session.user.orgId),
    listJobDocuments(session.user.orgId, id),
  ]);

  const jobLeadLabel =
    leadCandidates.find((c) => c.userId === job.jobLeadUserId)?.label ?? null;

  const autoReady =
    job.status === "upcoming"
      ? await evaluateAutoReady(session.user.orgId, id)
      : null;

  const pickerItems =
    inventorySource === "org"
      ? orgItems.map((i) => ({
          id: i.id,
          label: `${i.sku} — ${i.name} (qty ${i.totalQuantity})`,
        }))
      : clientItems.map((i) => ({
          id: i.id,
          label: `${i.sku} — ${i.name} (qty ${i.totalQuantity})`,
        }));

  const companyName =
    companies.find((c) => c.id === job.clientCompanyId)?.name ?? "Client";

  const showReturnCheckin =
    job.status === "ready" ||
    job.status === "completed" ||
    inventoryLines.some((l) => l.quantityLoaded > 0);

  const returnCheckinLines = showReturnCheckin
    ? await listJobReturnCheckinLines(session.user.orgId, id)
    : [];

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/dashboard/jobs"
          className="lp-link-quiet"
        >
          ← Jobs
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-3 mt-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="lp-page-title">{job.name}</h1>
              <StatusBadge status={job.status} kind="job" />
            </div>
            <p className="text-sm text-neutral-500 mt-1">
              {companyName}
              {job.quoteId ? (
                <>
                  {" · "}
                  <Link
                    href={`/dashboard/quotes/${job.quoteId}`}
                    className="lp-link-quiet"
                  >
                    Linked quote
                  </Link>
                </>
              ) : null}
              {jobLeadLabel ? (
                <>
                  {" "}
                  · Lead{" "}
                  <span className="text-neutral-800">{jobLeadLabel}</span>
                </>
              ) : null}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <DuplicateJobModal
              jobId={job.id}
              defaultLoadInStart={toLocalInputValue(job.loadInStart)}
              defaultLoadInEnd={toLocalInputValue(job.loadInEnd)}
              defaultLoadOutStart={toLocalInputValue(job.loadOutStart)}
              defaultLoadOutEnd={toLocalInputValue(job.loadOutEnd)}
            />
            {canManageCommercial(session.user) && (
              <form action={createInvoiceFromJob.bind(null, session.user.orgId, id)}>
                <Button type="submit" variant="secondary">
                  Create invoice
                </Button>
              </form>
            )}
            <Button asChild variant="outline">
              <Link href={`/dashboard/jobs/${job.id}/print`}>Print run sheet</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={`/dashboard/jobs/${job.id}/pull-list`}>
                Print pull list
              </Link>
            </Button>
          </div>
        </div>
      </div>

      <JobProgress
        inventoryLines={inventoryLines}
        fleetCount={fleetAssignments.length}
        loadInCrewCount={crewAssignments.filter((assignment) => assignment.phase === "LoadIn").length}
        loadOutCrewCount={crewAssignments.filter((assignment) => assignment.phase === "LoadOut").length}
      />
      <nav className="lp-job-sections" aria-label="Job sections">
        {["Summary", "Locations", "Inventory", "Fleet", "Crew", "Documents"].map((section) => (
          <a key={section} href={`#job-${section.toLowerCase()}`}>{section}</a>
        ))}
      </nav>

      {job.status === "draft" ? (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-3 text-sm text-amber-950 space-y-2">
          <p className="font-medium">Client request — draft</p>
          <p className="text-xs">
            Accept to move this job to upcoming so you can assign inventory,
            fleet, and crew. Deny if you will not take the request.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <form action={acceptDraftJob}>
              <input type="hidden" name="id" value={job.id} />
              <Button type="submit">Accept request</Button>
            </form>
            <form action={denyDraftJob}>
              <input type="hidden" name="id" value={job.id} />
              <ConfirmSubmitButton
                message="Deny this client job request? They will see it as denied."
                variant="destructive"
                size="sm"
              >
                Deny
              </ConfirmSubmitButton>
            </form>
          </div>
        </div>
      ) : null}
      {job.status === "denied" ? (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-3 text-sm text-red-950">
          <p className="font-medium">Request denied</p>
          <p className="text-xs mt-1">
            This client portal request was rejected. It will not move to
            upcoming.
          </p>
        </div>
      ) : null}
      {autoReady ? (
        <div
          className={`rounded-md border px-3 py-2 text-sm ${
            autoReady.eligible
              ? "border-emerald-300 bg-emerald-50 text-emerald-900"
              : "border-amber-200 bg-amber-50 text-amber-950"
          }`}
        >
          <p className="font-medium">
            {autoReady.eligible
              ? "Auto-ready rules met — status flips to ready when you save crew, fleet, or loaded qty."
              : "Auto-ready checklist"}
          </p>
          {!autoReady.eligible ? (
            <ul className="mt-1 list-disc pl-5 text-xs space-y-0.5">
              {autoReady.reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-2">
        <JobPanel id="job-summary" title="Summary">
          <JobSummaryEditor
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
              jobStart: toLocalInputValue(job.jobStart),
              jobEnd: toLocalInputValue(job.jobEnd),
              loadInStart: toLocalInputValue(job.loadInStart),
              loadInEnd: toLocalInputValue(job.loadInEnd),
              loadOutStart: toLocalInputValue(job.loadOutStart),
              loadOutEnd: toLocalInputValue(job.loadOutEnd),
            }}
          />
        </JobPanel>

        <JobPanel id="job-requirements" title="Requirements">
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
        </JobPanel>

        <JobPanel id="job-locations" title="Locations" count={locations.length}>
          {locations.length === 0 ? (
            <p className="text-sm text-neutral-500">No locations yet.</p>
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

        <JobPanel id="job-inventory" title="Inventory" count={inventoryLines.length}>
          <InventorySourceToggle jobId={job.id} source={inventorySource} />

          {inventoryLines.length === 0 ? (
            <p className="text-sm text-neutral-500">
              No inventory assigned yet.
            </p>
          ) : (
            <div className="lp-table-wrap">
              <table className="w-full min-w-[28rem] text-sm text-left">
                <thead>
                  <tr>
                    <th className="py-2 px-3 font-medium w-[6.5rem]">SKU</th>
                    <th className="py-2 px-3 font-medium">Item</th>
                    <th className="py-2 px-3 font-medium w-[11rem]">Qty</th>
                    <th className="py-2 px-2 font-medium w-10">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {inventoryLines.map((line) => (
                    <JobInventoryLineRow
                      key={line.id}
                      jobId={job.id}
                      line={line}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <CollapsibleAdd label="Assign inventory">
            <form action={addJobInventoryLine} className="space-y-2">
              <input type="hidden" name="jobId" value={job.id} />
              <input type="hidden" name="itemType" value={inventorySource} />
              {pickerItems.length === 0 ? (
                <p className="text-sm text-neutral-500">
                  No {inventorySource} inventory items available. Add them in
                  the catalog first.
                </p>
              ) : (
                <>
                  <label className="block text-sm text-neutral-600">
                    Item
                    <select
                      name="itemId"
                      required
                      className="mt-1 w-full border border-neutral-200 rounded px-3 py-2 text-sm bg-white"
                    >
                      <option value="">Select…</option>
                      {pickerItems.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-sm text-neutral-600">
                    Qty assigned
                    <input
                      name="quantityAssigned"
                      type="number"
                      min={1}
                      required
                      defaultValue={1}
                      className="mt-1 w-full border border-neutral-200 rounded px-3 py-2 text-sm"
                    />
                  </label>
                  <Button type="submit">Assign to job</Button>
                </>
              )}
            </form>
          </CollapsibleAdd>
        </JobPanel>

        <JobPanel id="job-fleet" title="Fleet" count={fleetAssignments.length}>
          {fleetAssignments.length === 0 ? (
            <p className="text-sm text-neutral-500">No vehicles assigned yet.</p>
          ) : (
            <div className="lp-table-wrap">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr>
                    <th className="py-2 px-3 font-medium">Vehicle</th>
                    <th className="py-2 px-3 font-medium">Plate</th>
                    <th className="py-2 px-2 font-medium w-10">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {fleetAssignments.map((row) => (
                    <tr key={row.fleetVehicleId}>
                      <td className="py-2 px-3 font-medium text-neutral-900">
                        {row.vehicleName}
                      </td>
                      <td className="py-2 px-3 text-neutral-500">
                        {row.vehiclePlate ?? "—"}
                      </td>
                      <td className="py-2 px-2 text-right">
                        <QuietRemove>
                          <form action={unassignFleetFromJob}>
                            <input type="hidden" name="jobId" value={job.id} />
                            <input
                              type="hidden"
                              name="fleetVehicleId"
                              value={row.fleetVehicleId}
                            />
                            <button type="submit">Remove</button>
                          </form>
                        </QuietRemove>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <CollapsibleAdd label="Assign vehicle">
            <form action={assignFleetToJob} className="space-y-2">
              <input type="hidden" name="jobId" value={job.id} />
              {assignableFleet.length === 0 ? (
                <p className="text-sm text-neutral-500">
                  No more active vehicles to assign. Add them under Fleet, or
                  remove an assignment first.
                </p>
              ) : (
                <>
                  <label className="block text-sm text-neutral-600">
                    Vehicle
                    <select
                      name="fleetVehicleId"
                      required
                      className="mt-1 w-full border border-neutral-200 rounded px-3 py-2 text-sm bg-white"
                    >
                      <option value="">Select…</option>
                      {assignableFleet.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name}
                          {v.plate ? ` (${v.plate})` : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Button type="submit">Assign vehicle</Button>
                </>
              )}
            </form>
          </CollapsibleAdd>
        </JobPanel>

        <JobPanel id="job-crew" title="Crew" count={crewAssignments.length}>
          {crewAssignments.length === 0 ? (
            <p className="text-sm text-neutral-500">No crew assigned yet.</p>
          ) : (
            <div className="lp-table-wrap">
              <table className="w-full min-w-[28rem] text-sm text-left">
                <thead>
                  <tr>
                    <th className="py-2 px-3 font-medium">Person</th>
                    <th className="py-2 px-3 font-medium">Phase</th>
                    <th className="py-2 px-3 font-medium">Role</th>
                    <th className="py-2 px-2 font-medium w-10">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {crewAssignments.map((row) => (
                    <tr key={row.id}>
                      <td className="py-2 px-3">
                        <p className="font-medium text-neutral-900">
                          {row.userLabel}
                        </p>
                        {row.userEmail ? (
                          <p className="text-xs text-neutral-500">
                            {row.userEmail}
                          </p>
                        ) : null}
                      </td>
                      <td className="py-2 px-3 text-neutral-700">{row.phase}</td>
                      <td className="py-2 px-3 text-neutral-700">
                        {row.assignedRole}
                      </td>
                      <td className="py-2 px-2 text-right">
                        <QuietRemove>
                          <form action={deleteJobAssignment}>
                            <input type="hidden" name="id" value={row.id} />
                            <input type="hidden" name="jobId" value={job.id} />
                            <button type="submit">Remove</button>
                          </form>
                        </QuietRemove>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <CollapsibleAdd label="Assign crew">
            <form action={addJobAssignment} className="space-y-2">
              <input type="hidden" name="jobId" value={job.id} />
              {crewCandidates.length === 0 ? (
                <p className="text-sm text-neutral-500">
                  No staff members available. Invite or mark users as Staff on
                  the Team page.
                </p>
              ) : (
                <>
                  <label className="block text-sm text-neutral-600">
                    Person
                    <select
                      name="userId"
                      required
                      className="mt-1 w-full border border-neutral-200 rounded px-3 py-2 text-sm bg-white"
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
                    <label className="block text-sm text-neutral-600">
                      Phase
                      <select
                        name="phase"
                        required
                        className="mt-1 w-full border border-neutral-200 rounded px-3 py-2 text-sm bg-white"
                        defaultValue="LoadIn"
                      >
                        {ASSIGNMENT_PHASES.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block text-sm text-neutral-600">
                      Role
                      <select
                        name="assignedRole"
                        required
                        className="mt-1 w-full border border-neutral-200 rounded px-3 py-2 text-sm bg-white"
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
          </CollapsibleAdd>
        </JobPanel>

        <JobPanel id="job-documents" title="Documents" count={jobDocuments.length}>
          <JobDocuments
            jobId={job.id}
            documents={jobDocuments}
            canUpload={canUploadDocuments(session.user)}
            storageConfigured={isStorageConfigured()}
            currentUserId={session.user.id}
            viewer={session.user}
          />
        </JobPanel>

        {showReturnCheckin ? (
          <JobPanel id="job-return-checkin" title="Strike return check-in">
            <JobReturnCheckin
              jobId={job.id}
              lines={returnCheckinLines}
              storageConfigured={isStorageConfigured()}
            />
          </JobPanel>
        ) : null}
      </div>

      <form action={deleteJob}>
        <input type="hidden" name="id" value={job.id} />
        <button
          type="submit"
          className="text-sm text-neutral-400 hover:text-red-700"
        >
          Delete job
        </button>
      </form>
    </div>
  );
}
