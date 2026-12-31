"use server";

import { and, asc, eq, inArray, or } from "drizzle-orm";
import { displayEmailForUi } from "@/lib/demo/display-email";
import { canManageJobs } from "@/lib/auth/permissions";
import { db, withOrgQueries, withOrgQuery } from "@/lib/db";
import type { JobInventoryLineView } from "@/lib/actions/job-inventory";
import type { JobFleetAssignmentView } from "@/lib/actions/job-fleet";
import type { CrewCandidate, JobAssignmentView } from "@/lib/actions/job-crew";
import {
  clientCompanies,
  clientInventoryItems,
  fleetVehicles,
  inventoryItems,
  jobAssignments,
  jobFleetAssignments,
  jobInventoryLines,
  jobLocations,
  jobs,
  orgMemberships,
  users,
  type ClientCompany,
  type ClientInventoryItem,
  type FleetVehicle,
  type InventoryItem,
  type Job,
  type JobLocation,
} from "@/lib/db/schema";
import {
  enrichJobInventoryLine,
  inventoryItemMapsForLines,
} from "@/lib/jobs/inventory-item-lookup";
import {
  getUsersWithApprovedTimeOff,
  jobAssignmentWindow,
} from "@/lib/jobs/availability-blocks";
import { listFleetHolds } from "@/lib/jobs/fleet-locks";
import {
  assignableVehicles,
  type AssignableVehicle,
} from "@/lib/jobs/vehicle-options";
import { requireSession } from "@/lib/org/context";
import { resolveObjectDownloadUrl } from "@/lib/storage/resolve-object-url";

function displayName(u: {
  firstName: string | null;
  lastName: string | null;
  email: string;
}): string {
  const name = [u.firstName, u.lastName].filter(Boolean).join(" ").trim();
  return name || displayEmailForUi(u.email);
}

/** `photoUrl` is the client catalog photo; org equipment has none. */
export type JobDetailLine = JobInventoryLineView & { photoUrl: string | null };

export type DashboardJobDetailCore = {
  job: Job;
  companies: ClientCompany[];
  locations: JobLocation[];
  inventoryLines: JobDetailLine[];
  pickerItems: { id: string; label: string }[];
  fleetAssignments: JobFleetAssignmentView[];
  assignableFleet: AssignableVehicle[];
  crewAssignments: JobAssignmentView[];
  crewCandidates: CrewCandidate[];
  leadCandidates: { userId: string; label: string }[];
};

/**
 * One org-scoped Neon batch for the heavy job-detail reads, instead of a dozen
 * parallel withOrgQuery rounds each re-fetching the job and full catalogs.
 */
export async function loadDashboardJobDetailCore(
  orgId: string,
  jobId: string,
  inventorySource: "org" | "client"
): Promise<DashboardJobDetailCore | null> {
  const session = await requireSession();
  if (!canManageJobs(session.user)) throw new Error("Forbidden");
  if (session.user.orgId !== orgId) throw new Error("Forbidden");
  if (!db) throw new Error("Database not configured");

  const [
    jobRows,
    companies,
    locations,
    inventoryLinesRaw,
    fleetAssignments,
    crewRows,
    allActiveVehicles,
    fleetAssignedRows,
  ] = await withOrgQueries(orgId, (database) => {
    const jobQuery = database
      .select()
      .from(jobs)
      .where(and(eq(jobs.id, jobId), eq(jobs.orgId, orgId)))
      .limit(1);

    const companiesQuery = database
      .select()
      .from(clientCompanies)
      .where(eq(clientCompanies.orgId, orgId))
      .orderBy(asc(clientCompanies.name));

    const locationsQuery = database
      .select()
      .from(jobLocations)
      .where(and(eq(jobLocations.jobId, jobId), eq(jobLocations.orgId, orgId)))
      .orderBy(asc(jobLocations.sortOrder));

    const linesQuery = database
      .select()
      .from(jobInventoryLines)
      .where(
        and(eq(jobInventoryLines.jobId, jobId), eq(jobInventoryLines.orgId, orgId))
      )
      .orderBy(asc(jobInventoryLines.itemType));

    const fleetQuery = database
      .select({
        jobId: jobFleetAssignments.jobId,
        fleetVehicleId: jobFleetAssignments.fleetVehicleId,
        orgId: jobFleetAssignments.orgId,
        vehicleName: fleetVehicles.name,
        vehiclePlate: fleetVehicles.plate,
      })
      .from(jobFleetAssignments)
      .innerJoin(
        fleetVehicles,
        eq(jobFleetAssignments.fleetVehicleId, fleetVehicles.id)
      )
      .where(
        and(
          eq(jobFleetAssignments.jobId, jobId),
          eq(jobFleetAssignments.orgId, orgId)
        )
      )
      .orderBy(asc(fleetVehicles.name));

    const crewQuery = database
      .select()
      .from(jobAssignments)
      .where(
        and(eq(jobAssignments.jobId, jobId), eq(jobAssignments.orgId, orgId))
      )
      .orderBy(asc(jobAssignments.phase), asc(jobAssignments.createdAt));

    const vehiclesQuery = database
      .select()
      .from(fleetVehicles)
      .where(
        and(eq(fleetVehicles.orgId, orgId), eq(fleetVehicles.isActive, true))
      )
      .orderBy(asc(fleetVehicles.name));

    const assignedFleetQuery = database
      .select()
      .from(jobFleetAssignments)
      .where(
        and(
          eq(jobFleetAssignments.jobId, jobId),
          eq(jobFleetAssignments.orgId, orgId)
        )
      );

    return [
      jobQuery,
      companiesQuery,
      locationsQuery,
      linesQuery,
      fleetQuery,
      crewQuery,
      vehiclesQuery,
      assignedFleetQuery,
    ];
  });

  const job = (jobRows as Job[])[0];
  if (!job) return null;

  const lines = inventoryLinesRaw as (typeof jobInventoryLines.$inferSelect)[];
  const lineItemMaps = await inventoryItemMapsForLines(orgId, lines);
  const inventoryLines: JobDetailLine[] = await Promise.all(
    lines.map(async (line) => {
      const photoKey = line.clientItemId
        ? lineItemMaps.clientById.get(line.clientItemId)?.photoStorageKey
        : null;
      return {
        ...line,
        ...enrichJobInventoryLine(line, lineItemMaps),
        photoUrl: photoKey ? await resolveObjectDownloadUrl(photoKey) : null,
      };
    })
  );

  const pickerSource =
    inventorySource === "org"
      ? (
          await withOrgQuery<InventoryItem[]>(orgId, (database) =>
            database
              .select()
              .from(inventoryItems)
              .where(eq(inventoryItems.orgId, orgId))
              .orderBy(asc(inventoryItems.name))
          )
        ).map((i) => ({
          id: i.id,
          label: `${i.sku} — ${i.name} (qty ${i.totalQuantity})`,
        }))
      : (
          await withOrgQuery<ClientInventoryItem[]>(orgId, (database) =>
            database
              .select()
              .from(clientInventoryItems)
              .where(
                and(
                  eq(clientInventoryItems.orgId, orgId),
                  eq(clientInventoryItems.clientCompanyId, job.clientCompanyId)
                )
              )
              .orderBy(asc(clientInventoryItems.name))
          )
        ).map((i) => ({
          id: i.id,
          label: `${i.sku} — ${i.name} (qty ${i.totalQuantity})`,
        }));

  const assignedFleetIds = new Set(
    (fleetAssignedRows as { fleetVehicleId: string }[]).map(
      (a) => a.fleetVehicleId
    )
  );
  const assignableFleet = assignableVehicles(
    (allActiveVehicles as FleetVehicle[]).filter(
      (v) => !assignedFleetIds.has(v.id)
    ),
    await listFleetHolds({ orgId, excludeJobId: jobId })
  );

  const assignments = crewRows as (typeof jobAssignments.$inferSelect)[];
  let crewAssignments: JobAssignmentView[] = [];
  if (assignments.length > 0) {
    const userIds = [...new Set(assignments.map((r) => r.userId))];
    const people = await db
      .select({
        id: users.id,
        firstName: users.firstName,
        lastName: users.lastName,
        email: users.email,
      })
      .from(users)
      .where(inArray(users.id, userIds));
    const byId = new Map(people.map((u) => [u.id, u]));
    crewAssignments = assignments.map((row) => {
      const u = byId.get(row.userId);
      return {
        ...row,
        userEmail: u?.email ? displayEmailForUi(u.email) : "",
        userLabel: u ? displayName(u) : "Unknown user",
      };
    });
  }

  let blocked = new Set<string>();
  const window = jobAssignmentWindow(job);
  if (window) {
    blocked = await getUsersWithApprovedTimeOff({
      orgId,
      windowStart: window.start,
      windowEnd: window.end,
    });
  }

  const staffRows = await db
    .select({
      userId: users.id,
      firstName: users.firstName,
      lastName: users.lastName,
      email: users.email,
    })
    .from(orgMemberships)
    .innerJoin(users, eq(orgMemberships.userId, users.id))
    .where(and(eq(orgMemberships.orgId, orgId), eq(orgMemberships.isStaff, true)))
    .orderBy(asc(users.lastName), asc(users.firstName), asc(users.email));

  const crewCandidates: CrewCandidate[] = staffRows
    .filter((r) => !blocked.has(r.userId))
    .map((r) => ({
      userId: r.userId,
      email: displayEmailForUi(r.email),
      label: displayName(r),
    }));

  const leadRows = await db
    .select({
      userId: users.id,
      firstName: users.firstName,
      lastName: users.lastName,
      email: users.email,
    })
    .from(orgMemberships)
    .innerJoin(users, eq(orgMemberships.userId, users.id))
    .where(
      and(
        eq(orgMemberships.orgId, orgId),
        or(
          eq(orgMemberships.isStaff, true),
          eq(orgMemberships.isManager, true)
        )
      )
    )
    .orderBy(asc(users.lastName), asc(users.firstName), asc(users.email));

  const leadCandidates = leadRows.map((r) => ({
    userId: r.userId,
    label: displayName(r),
  }));

  return {
    job,
    companies: companies as ClientCompany[],
    locations: locations as JobLocation[],
    inventoryLines,
    pickerItems: pickerSource,
    fleetAssignments: fleetAssignments as JobFleetAssignmentView[],
    assignableFleet,
    crewAssignments,
    crewCandidates,
    leadCandidates,
  };
}