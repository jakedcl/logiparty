"use server";

import { and, asc, count, eq, gte, inArray, lt, notInArray, or } from "drizzle-orm";
import { canManageJobs } from "@/lib/auth/permissions";
import { db, withOrgQuery } from "@/lib/db";
import {
  listCrewCandidates,
  listJobAssignments,
  type CrewCandidate,
  type JobAssignmentView,
} from "@/lib/actions/job-crew";
import {
  listAssignableFleetVehicles,
  listJobFleetAssignments,
  type JobFleetAssignmentView,
} from "@/lib/actions/job-fleet";
import {
  buildDispatchEvents,
  type DispatchEvent,
  type DispatchJobRow,
  type DispatchLocation,
} from "@/lib/jobs/dispatch";
import { dispatchWeekQueryWindow } from "@/lib/jobs/dispatch-week";
import {
  buildDispatchProblems,
  type DispatchProblem,
  type FleetOverlapAssignment,
} from "@/lib/jobs/dispatch-alerts";
import {
  LOCKING_JOB_STATUSES,
  OFF_SCHEDULE_JOB_STATUSES,
} from "@/lib/jobs/status";
import {
  clientCompanies,
  fleetVehicles,
  jobAssignments,
  jobFleetAssignments,
  jobLocations,
  jobs,
  orgMemberships,
  staffCapabilityTags,
} from "@/lib/db/schema";
import { requireSession } from "@/lib/org/context";
import { getOrgTimeZone } from "@/lib/org/time-zone";

export type DispatchPayload = {
  /** Today and the six days after it. */
  dayKeys: string[];
  events: DispatchEvent[];
  problems: DispatchProblem[];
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

  const timeZone = await getOrgTimeZone(orgId);
  const { dayKeys, rangeStart, rangeEndExclusive } = dispatchWeekQueryWindow(
    now,
    timeZone
  );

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
          notInArray(jobs.status, OFF_SCHEDULE_JOB_STATUSES),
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
    return { dayKeys, events: [], problems: [] };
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
    withOrgQuery<
      { jobId: string; vehicleId: string; vehicleName: string }[]
    >(orgId, (database) =>
      database
        .select({
          jobId: jobFleetAssignments.jobId,
          vehicleId: fleetVehicles.id,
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
    dayKeys,
    { locationsByJobId, trucksByJobId, crewCountByJobId },
    timeZone
  );

  const vehicleIds = [...new Set(fleetRows.map((row) => row.vehicleId))];
  let overlapAssignments: FleetOverlapAssignment[] = [];
  if (vehicleIds.length > 0) {
    overlapAssignments = await withOrgQuery<FleetOverlapAssignment[]>(
      orgId,
      (database) =>
        database
          .select({
            jobId: jobs.id,
            jobName: jobs.name,
            jobStatus: jobs.status,
            vehicleId: fleetVehicles.id,
            vehicleName: fleetVehicles.name,
            jobStart: jobs.jobStart,
            jobEnd: jobs.jobEnd,
            loadInStart: jobs.loadInStart,
            loadOutEnd: jobs.loadOutEnd,
          })
          .from(jobFleetAssignments)
          .innerJoin(jobs, eq(jobFleetAssignments.jobId, jobs.id))
          .innerJoin(
            fleetVehicles,
            eq(jobFleetAssignments.fleetVehicleId, fleetVehicles.id)
          )
          .where(
            and(
              eq(jobFleetAssignments.orgId, orgId),
              inArray(fleetVehicles.id, vehicleIds),
              inArray(jobs.status, LOCKING_JOB_STATUSES)
            )
          )
    );
  }

  const problems = buildDispatchProblems({
    events,
    overlapAssignments,
  });

  return { dayKeys, events, problems };
}

export type DispatchAssignCrewCandidate = CrewCandidate & {
  tags: string[];
};

export type DispatchAssignSheetData = {
  jobId: string;
  jobName: string;
  jobStatus: string;
  clientName: string;
  fleetAssignments: JobFleetAssignmentView[];
  assignableFleet: { id: string; name: string; plate: string | null }[];
  crewAssignments: JobAssignmentView[];
  crewCandidates: DispatchAssignCrewCandidate[];
};

/**
 * Truck and crew context for the dispatch assign sheet.
 * Candidate lists reuse the same job-detail loaders (staff only, approved
 * time off excluded). Fleet locks still run inside assignFleetToJob.
 */
export async function loadDispatchAssignSheet(
  jobId: string
): Promise<DispatchAssignSheetData> {
  const session = await requireDispatchAccess();
  const orgId = session.user.orgId;

  const jobRows = await withOrgQuery<
    { id: string; name: string; status: string; clientName: string }[]
  >(orgId, (database) =>
    database
      .select({
        id: jobs.id,
        name: jobs.name,
        status: jobs.status,
        clientName: clientCompanies.name,
      })
      .from(jobs)
      .innerJoin(clientCompanies, eq(jobs.clientCompanyId, clientCompanies.id))
      .where(and(eq(jobs.id, jobId), eq(jobs.orgId, orgId)))
      .limit(1)
  );
  const job = jobRows[0];
  if (!job) throw new Error("Job not found");

  const [fleetAssignments, assignableFleet, crewAssignments, crewCandidates] =
    await Promise.all([
      listJobFleetAssignments(orgId, jobId),
      listAssignableFleetVehicles(orgId, jobId),
      listJobAssignments(orgId, jobId),
      listCrewCandidates(orgId, jobId),
    ]);

  const candidateIds = crewCandidates.map((c) => c.userId);
  const tagsByUserId = new Map<string, string[]>();
  if (candidateIds.length > 0 && db) {
    // Memberships and capability tags are read on the owner connection,
    // same as the team directory. The app role is not granted those tables.
    const tagRows = await db
      .select({
        userId: orgMemberships.userId,
        tag: staffCapabilityTags.tag,
      })
      .from(staffCapabilityTags)
      .innerJoin(
        orgMemberships,
        eq(staffCapabilityTags.membershipId, orgMemberships.id)
      )
      .where(
        and(
          eq(orgMemberships.orgId, orgId),
          inArray(orgMemberships.userId, candidateIds)
        )
      )
      .orderBy(asc(staffCapabilityTags.tag));
    for (const row of tagRows) {
      const list = tagsByUserId.get(row.userId) ?? [];
      list.push(row.tag);
      tagsByUserId.set(row.userId, list);
    }
  }

  return {
    jobId: job.id,
    jobName: job.name,
    jobStatus: job.status,
    clientName: job.clientName,
    fleetAssignments,
    assignableFleet: assignableFleet.map((v) => ({
      id: v.id,
      name: v.name,
      plate: v.plate,
    })),
    crewAssignments,
    crewCandidates: crewCandidates.map((c) => ({
      ...c,
      tags: tagsByUserId.get(c.userId) ?? [],
    })),
  };
}