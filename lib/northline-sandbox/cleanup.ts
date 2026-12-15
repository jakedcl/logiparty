import { neon } from "@neondatabase/serverless";
import { lt } from "drizzle-orm";
import { db } from "@/lib/db";
import { northlinePublicDemoInstances } from "@/lib/db/schema";
import {
  assertNorthlineSandboxDatabase,
  isNorthlinePublicDemoDeployed,
} from "@/lib/northline-sandbox/public-demo";

const DEFAULT_IDLE_MS = 2 * 60 * 60 * 1000;

function idleCutoffMs(): number {
  const raw = process.env.NORTHLINE_PUBLIC_DEMO_IDLE_HOURS?.trim();
  if (!raw) return DEFAULT_IDLE_MS;
  const hours = Number(raw);
  if (!Number.isFinite(hours) || hours <= 0) return DEFAULT_IDLE_MS;
  return hours * 60 * 60 * 1000;
}

export async function cleanupIdleNorthlinePublicDemos(): Promise<{
  removed: number;
}> {
  if (!isNorthlinePublicDemoDeployed()) {
    return { removed: 0 };
  }
  assertNorthlineSandboxDatabase();
  if (!db) return { removed: 0 };

  const cutoff = new Date(Date.now() - idleCutoffMs());
  const stale = await db
    .select()
    .from(northlinePublicDemoInstances)
    .where(lt(northlinePublicDemoInstances.lastSeenAt, cutoff))
    .limit(50);

  if (stale.length === 0) return { removed: 0 };

  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not configured");
  const client = neon(url);

  let removed = 0;
  for (const row of stale) {
    await client.transaction((txn) => [
      txn`
        DELETE FROM jobs j
        USING organizations o
        WHERE j.org_id = o.id AND o.id = ${row.orgId}::uuid
      `,
      txn`DELETE FROM organizations WHERE id = ${row.orgId}::uuid`,
      txn`
        DELETE FROM northline_sandbox_workspace WHERE id = ${row.id}
      `,
      txn`
        DELETE FROM northline_public_demo_instances WHERE id = ${row.id}
      `,
    ]);
    removed += 1;
  }

  return { removed };
}