import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  restoreNorthlineFixture,
  wipeNorthlineOrganization,
} from "@/lib/db/seed-northline-restore";
import { NORTHLINE_FIXTURE_REFERENCE } from "@/lib/northline-sandbox/fixture";
import { bumpSandboxResetGeneration } from "@/lib/northline-sandbox/workspace";

const RESET_LOCK_KEY = "logiparty:northline-sandbox-reset";

/**
 * Advisory-locked Northline-only fixture restore. Safe under concurrent use.
 */
export async function resetNorthlineSandboxWorkspace(
  passwordHash: string
): Promise<{ resetGeneration: number; simulatedAt: Date }> {
  if (!db) throw new Error("DATABASE_URL is not configured");

  await db.execute(
    sql`SELECT pg_advisory_lock(hashtextextended(${RESET_LOCK_KEY}, 0))`
  );

  try {
    await wipeNorthlineOrganization(db);
    await restoreNorthlineFixture(db, passwordHash, NORTHLINE_FIXTURE_REFERENCE);
    const workspace = await bumpSandboxResetGeneration(NORTHLINE_FIXTURE_REFERENCE);
    return {
      resetGeneration: workspace.resetGeneration,
      simulatedAt: workspace.simulatedAt,
    };
  } finally {
    await db.execute(
      sql`SELECT pg_advisory_unlock(hashtextextended(${RESET_LOCK_KEY}, 0))`
    );
  }
}