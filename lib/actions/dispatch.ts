"use server";

import { and, asc, count, eq, gte, inArray, lt, ne, or } from "drizzle-orm";
import { canManageJobs } from "@/lib/auth/permissions";
import { db, withOrgQuery } from "@/lib/db";
import {
  buildDispatchEvents,
  dispatchQueryWindow,
  type DispatchEvent,
  type DispatchJobRow,
  type DispatchLocation,
} from "@/lib/jobs/dispatch";
import {
  clientCompanies,
  fleetVehicles,
  jobAssignments,
  jobFleetAssignments,
  jobLocations,
  jobs,
} from "@/lib/db/schema";
import { requireSession } from "@/lib/org/context";

export type DispatchPayload = {
  todayKey: string;
  tomorrowKey: string;
  events: DispatchEvent[];
};

async function requireDispatchAccess() {
  const session = await requireSession();
  if (!canManageJobs(session.user)) throw new Error("Forbidden");
  if (!db) throw new Error("Database not configured");
  return session;
}

export async function loadDispatch(
  orgId: string,
  now: Date = new Date()
): Promise<DispatchPayload> {
  const session = await requireDispatchAccess();
  if (session.user.orgId !== orgId) throw new Error("Forbidden");

  const { todayKey, tomorrowKey, rangeStart, rangeEndExclusive } =
    dispatchQueryWindow(now);

  const jobRows = await withOrgQuery<DispatchJobRow[]>(orgId, (database) =>
    database
      .select({
        id: jobs.id,
        name: jobs.name,
        status: jobs.status,
        clientName: clientCompanies.name,
        loadInStart: jobs.loadInStart,
        loadOutStart: jobs.loadOutStart,
      })
      .from(jobs)
      .innerJoin(clientCompanies, eq(jobs.clientCompanyId, clientCompanies.id))
      .where(
        and(
          eq(jobs.orgId, orgId),
          ne(jobs.status, "denied"),
          or(
            and(
              gte(jobs.loadInStart, rangeStart),
              lt(jobs.loadInStart, rangeEndExclusive)
            ),
            and(
              gte(jobs.loadOutStart, rangeStart),
              lt(jobs.loadOutStart, rangeEndExclusive)
            )
          )
        )
      )
      .orderBy(asc(jobs.loadInStart), asc(jobs.name))
  );

  const jobIds = jobRows.map((j) => j.id);
  if (jobIds.length === 0) {
    return { todayKey, tomorrowKey, events: [] };
  }

  const [locationRows, fleetRows, crewRows] = await Promise.all([
    withOrgQuery<
      {
        jobId: string;
        label: string;
        address: string;
        sortOrder: number;
      }[]
    >(orgId, (database) =>
      database
        .select({
          jobId: jobLocations.jobId,
          label: jobLocations.label,
          address: jobLocations.address,
          sortOrder: jobLocations.sortOrder,
        })
        .from(jobLocations)
        .where(
          and(eq(jobLocations.orgId, orgId), inArray(jobLocations.jobId, jobIds))
        )
        .orderBy(asc(jobLocations.sortOrder))
    ),
    withOrgQuery<{ jobId: string; vehicleName: string }[]>(orgId, (database) =>
      database
        .select({
          jobId: jobFleetAssignments.jobId,
          vehicleName: fleetVehicles.name,
        })
        .from(jobFleetAssignments)
        .innerJoin(
          fleetVehicles,
          eq(jobFleetAssignments.fleetVehicleId, fleetVehicles.id)
        )
        .where(
          and(
            eq(jobFleetAssignments.orgId, orgId),
            inArray(jobFleetAssignments.jobId, jobIds)
          )
        )
        .orderBy(asc(fleetVehicles.name))
    ),
    withOrgQuery<{ jobId: string; crewCount: number }[]>(orgId, (database) =>
      database
        .select({
          jobId: jobAssignments.jobId,
          crewCount: count(),
        })
        .from(jobAssignments)
        .where(
          and(
            eq(jobAssignments.orgId, orgId),
            inArray(jobAssignments.jobId, jobIds)
          )
        )
        .groupBy(jobAssignments.jobId)
    ),
  ]);

  const locationsByJobId = new Map<string, DispatchLocation[]>();
  for (const row of locationRows) {
    const list = locationsByJobId.get(row.jobId) ?? [];
    list.push({
      label: row.label,
      address: row.address,
      sortOrder: row.sortOrder,
    });
    locationsByJobId.set(row.jobId, list);
  }

  const trucksByJobId = new Map<string, string[]>();
  for (const row of fleetRows) {
    const list = trucksByJobId.get(row.jobId) ?? [];
    list.push(row.vehicleName);
    trucksByJobId.set(row.jobId, list);
  }

  const crewCountByJobId = new Map<string, number>();
  for (const row of crewRows) {
    crewCountByJobId.set(row.jobId, Number(row.crewCount));
  }

  const events = buildDispatchEvents(
    jobRows,
    { todayKey, tomorrowKey },
    { locationsByJobId, trucksByJobId, crewCountByJobId }
  );

  return { todayKey, tomorrowKey, events };
}