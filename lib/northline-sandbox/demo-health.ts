import { eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  clientCompanies,
  jobs,
  northlinePublicDemoInstances,
  organizations,
} from "@/lib/db/schema";

/**
 * Provisioning recovery uses the Neon/migration DATABASE_URL role (owner), not
 * `logiparty_app`, so org-wide counts are not affected by RLS session vars.
 * Do not use this for per-request “health” that punishes visitors who delete data.
 */

export async function organizationExists(orgId: string): Promise<boolean> {
  if (!db) return true;
  const [org] = await db
    .select({ id: organizations.id })
    .from(organizations)
    .where(eq(organizations.id, orgId))
    .limit(1);
  return Boolean(org);
}

/** True when the org row is gone or the copy was never seeded (no jobs and no clients). */
export async function northlinePublicDemoOrgNeedsRecovery(
  orgId: string
): Promise<boolean> {
  if (!db) return false;
  if (!(await organizationExists(orgId))) return true;

  const [jobRow] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(jobs)
    .where(eq(jobs.orgId, orgId));
  const [clientRow] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(clientCompanies)
    .where(eq(clientCompanies.orgId, orgId));

  const jobsCount = jobRow?.n ?? 0;
  const clientsCount = clientRow?.n ?? 0;
  return jobsCount === 0 && clientsCount === 0;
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