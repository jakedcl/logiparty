"use server";

import { and, asc, desc, eq, gt, inArray } from "drizzle-orm";
import type { JobFleetAssignmentView } from "@/lib/actions/job-fleet";
import { canViewMyJobs } from "@/lib/auth/permissions";
import { db, withOrgQuery } from "@/lib/db";
import {
  clientCompanies,
  fleetVehicles,
  jobAssignments,
  jobFleetAssignments,
  jobInventoryLines,
  jobLocations,
  jobs,
  type ClientCompany,
  type Job,
  type JobInventoryLine,
  type JobLocation,
} from "@/lib/db/schema";
import {
  withItemDetails,
  type JobDetailLine,
} from "@/lib/jobs/inventory-item-lookup";
import { quantityStillOut, type OutLateLineCounts } from "@/lib/jobs/out-late";
import { requireSession } from "@/lib/org/context";

async function requireMyJobsAccess() {
  const session = await requireSession();
  if (!canViewMyJobs(session.user)) throw new Error("Forbidden");
  if (!db) throw new Error("Database not configured");
  return session;
}

export type MyJobListItem = Job & {
  clientCompanyName: string;
  phases: string[];
  /** Pieces loaded on this job that nobody has checked back in. */
  piecesOut: number;
};

export async function listMyJobs(orgId: string): Promise<MyJobListItem[]> {
  const session = await requireMyJobsAccess();
  if (session.user.orgId !== orgId) throw new Error("Forbidden");

  const assignments = await withOrgQuery<
    { jobId: string; phase: string }[]
  >(orgId, (database) =>
    database
      .select({
        jobId: jobAssignments.jobId,
        phase: jobAssignments.phase,
      })
      .from(jobAssignments)
      .where(
        and(
          eq(jobAssignments.orgId, orgId),
          eq(jobAssignments.userId, session.user.id)
        )
      )
  );

  if (assignments.length === 0) return [];

  const phasesByJob = new Map<string, string[]>();
  for (const a of assignments) {
    const list = phasesByJob.get(a.jobId) ?? [];
    if (!list.includes(a.phase)) list.push(a.phase);
    phasesByJob.set(a.jobId, list);
  }

  const jobIds = [...phasesByJob.keys()];
  const [jobRows, companies, loadedLines] = await Promise.all([
    withOrgQuery<Job[]>(orgId, (database) =>
      database
        .select()
        .from(jobs)
        .where(and(eq(jobs.orgId, orgId), inArray(jobs.id, jobIds)))
        .orderBy(desc(jobs.jobStart), desc(jobs.createdAt))
    ),
    withOrgQuery<ClientCompany[]>(orgId, (database) =>
      database
        .select()
        .from(clientCompanies)
        .where(eq(clientCompanies.orgId, orgId))
    ),
    withOrgQuery<(OutLateLineCounts & { jobId: string })[]>(
      orgId,
      (database) =>
        database
          .select({
            jobId: jobInventoryLines.jobId,
            quantityLoaded: jobInventoryLines.quantityLoaded,
            quantityReturned: jobInventoryLines.quantityReturned,
            quantityMissing: jobInventoryLines.quantityMissing,
            quantityDamaged: jobInventoryLines.quantityDamaged,
            returnCheckedInAt: jobInventoryLines.returnCheckedInAt,
          })
          .from(jobInventoryLines)
          .where(
            and(
              eq(jobInventoryLines.orgId, orgId),
              inArray(jobInventoryLines.jobId, jobIds),
              gt(jobInventoryLines.quantityLoaded, 0)
            )
          )
    ),
  ]);

  const piecesOut = new Map<string, number>();
  for (const line of loadedLines) {
    piecesOut.set(
      line.jobId,
      (piecesOut.get(line.jobId) ?? 0) + quantityStillOut(line)
    );
  }

  const companyName = new Map(companies.map((c) => [c.id, c.name]));

  return jobRows.map((job) => ({
    ...job,
    clientCompanyName: companyName.get(job.clientCompanyId) ?? "Client",
    phases: phasesByJob.get(job.id) ?? [],
    piecesOut: piecesOut.get(job.id) ?? 0,
  }));
}

export async function getMyJob(
  orgId: string,
  jobId: string
): Promise<
  | (Job & {
      clientCompanyName: string;
      myPhases: string[];
      myRoles: string[];
      myAssignmentRows: { id: string; phase: string; assignedRole: string }[];
    })
  | null
> {
  const session = await requireMyJobsAccess();
  if (session.user.orgId !== orgId) throw new Error("Forbidden");

  const myAssignments = await withOrgQuery<
    { id: string; phase: string; assignedRole: string }[]
  >(orgId, (database) =>
    database
      .select({
        id: jobAssignments.id,
        phase: jobAssignments.phase,
        assignedRole: jobAssignments.assignedRole,
      })
      .from(jobAssignments)
      .where(
        and(
          eq(jobAssignments.orgId, orgId),
          eq(jobAssignments.jobId, jobId),
          eq(jobAssignments.userId, session.user.id)
        )
      )
      .orderBy(asc(jobAssignments.phase))
  );

  if (myAssignments.length === 0) return null;

  const jobRows = await withOrgQuery<Job[]>(orgId, (database) =>
    database
      .select()
      .from(jobs)
      .where(and(eq(jobs.id, jobId), eq(jobs.orgId, orgId)))
      .limit(1)
  );
  const job = jobRows[0];
  if (!job) return null;

  const companies = await withOrgQuery<ClientCompany[]>(orgId, (database) =>
    database
      .select()
      .from(clientCompanies)
      .where(
        and(
          eq(clientCompanies.id, job.clientCompanyId),
          eq(clientCompanies.orgId, orgId)
        )
      )
      .limit(1)
  );

  return {
    ...job,
    clientCompanyName: companies[0]?.name ?? "Client",
    myPhases: myAssignments.map((a) => a.phase),
    myRoles: myAssignments.map((a) => a.assignedRole),
    myAssignmentRows: myAssignments,
  };
}

export type MyJobDetail = {
  job: NonNullable<Awaited<ReturnType<typeof getMyJob>>>;
  lines: JobDetailLine[];
  locations: JobLocation[];
  vehicles: JobFleetAssignmentView[];
};

/** Everything the crew job page shows, or null when they are not on the job. */
export async function loadMyJobDetail(
  orgId: string,
  jobId: string
): Promise<MyJobDetail | null> {
  const job = await getMyJob(orgId, jobId);
  if (!job) return null;

  const [lineRows, locations, vehicles] = await Promise.all([
    withOrgQuery<JobInventoryLine[]>(orgId, (database) =>
      database
        .select()
        .from(jobInventoryLines)
        .where(
          and(
            eq(jobInventoryLines.jobId, jobId),
            eq(jobInventoryLines.orgId, orgId)
          )
        )
    ),
    withOrgQuery<JobLocation[]>(orgId, (database) =>
      database
        .select()
        .from(jobLocations)
        .where(
          and(eq(jobLocations.jobId, jobId), eq(jobLocations.orgId, orgId))
        )
        .orderBy(asc(jobLocations.sortOrder))
    ),
    withOrgQuery<JobFleetAssignmentView[]>(orgId, (database) =>
      database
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
        .orderBy(asc(fleetVehicles.name))
    ),
  ]);

  const lines = await withItemDetails(orgId, lineRows);
  return { job, lines, locations, vehicles };
}
