import { eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  clientCompanies,
  jobs,
  northlinePublicDemoInstances,
  organizations,
} from "@/lib/db/schema";

/** Minimum rows expected after a full Northline public-demo seed. */
export const NORTHLINE_DEMO_MIN_JOBS = 10;
export const NORTHLINE_DEMO_MIN_CLIENT_COMPANIES = 10;

export async function northlinePublicDemoOrgIsHealthy(
  orgId: string
): Promise<boolean> {
  if (!db) return true;

  const [org] = await db
    .select({ id: organizations.id })
    .from(organizations)
    .where(eq(organizations.id, orgId))
    .limit(1);
  if (!org) return false;

  const [jobRow] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(jobs)
    .where(eq(jobs.orgId, orgId));
  const [clientRow] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(clientCompanies)
    .where(eq(clientCompanies.orgId, orgId));

  return (
    (jobRow?.n ?? 0) >= NORTHLINE_DEMO_MIN_JOBS &&
    (clientRow?.n ?? 0) >= NORTHLINE_DEMO_MIN_CLIENT_COMPANIES
  );
}

export async function findPublicDemoInstance(instanceId: string) {
  if (!db) return null;
  const [row] = await db
    .select()
    .from(northlinePublicDemoInstances)
    .where(eq(northlinePublicDemoInstances.id, instanceId))
    .limit(1);
  return row ?? null;
}