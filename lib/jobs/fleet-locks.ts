import { and, asc, eq, ne } from "drizzle-orm";
import { withOrgQuery } from "@/lib/db";
import { jobFleetAssignments, jobs } from "@/lib/db/schema";
import { lockActiveConditions } from "@/lib/jobs/lock-window";
import type { VehicleHold } from "@/lib/jobs/vehicle-options";
import { getEffectiveNow } from "@/lib/time/effective-now";

/** Vehicles that other upcoming/ready jobs hold right now, with the job's name. */
export async function listFleetHolds(args: {
  orgId: string;
  excludeJobId: string;
  fleetVehicleId?: string;
}): Promise<VehicleHold[]> {
  const { orgId, excludeJobId, fleetVehicleId } = args;
  const now = await getEffectiveNow();
  return withOrgQuery<VehicleHold[]>(orgId, (database) =>
    database
      .select({
        fleetVehicleId: jobFleetAssignments.fleetVehicleId,
        jobName: jobs.name,
      })
      .from(jobFleetAssignments)
      .innerJoin(jobs, eq(jobFleetAssignments.jobId, jobs.id))
      .where(
        and(
          eq(jobFleetAssignments.orgId, orgId),
          ne(jobs.id, excludeJobId),
          fleetVehicleId
            ? eq(jobFleetAssignments.fleetVehicleId, fleetVehicleId)
            : undefined,
          ...lockActiveConditions(now)
        )
      )
      .orderBy(asc(jobs.loadInStart), asc(jobs.name))
  );
}

export async function assertFleetAssignable(args: {
  orgId: string;
  jobId: string;
  fleetVehicleId: string;
}) {
  const [hold] = await listFleetHolds({
    orgId: args.orgId,
    excludeJobId: args.jobId,
    fleetVehicleId: args.fleetVehicleId,
  });
  if (hold) {
    throw new Error(
      `That vehicle is booked on ${hold.jobName} until its load-out ends or the job is completed.`
    );
  }
}
