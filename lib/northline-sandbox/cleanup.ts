import { neon } from "@neondatabase/serverless";
import {
  assertNorthlineSandboxDatabase,
  isNorthlinePublicDemoDeployed,
} from "@/lib/northline-sandbox/public-demo";

const DEFAULT_IDLE_MS = 2 * 60 * 60 * 1000;
const COPIES_PER_BATCH = 25;
const USERS_PER_BATCH = 500;
/** Stop starting new batches here, well inside the cron route's maxDuration. */
const DEFAULT_BUDGET_MS = 200_000;

function idleCutoffMs(): number {
  const raw = process.env.NORTHLINE_PUBLIC_DEMO_IDLE_HOURS?.trim();
  if (!raw) return DEFAULT_IDLE_MS;
  const hours = Number(raw);
  if (!Number.isFinite(hours) || hours <= 0) return DEFAULT_IDLE_MS;
  return hours * 60 * 60 * 1000;
}

/**
 * Delete idle visitor copies, then the sample users they leave behind. Works
 * in small batches until nothing is left or the time budget runs out; the next
 * run carries on from there. Only ever touches `nlp-` copies, so the shared
 * `northline` workspace stays.
 */
export async function cleanupIdleNorthlinePublicDemos({
  budgetMs = DEFAULT_BUDGET_MS,
}: { budgetMs?: number } = {}): Promise<{
  removed: number;
  usersRemoved: number;
  finished: boolean;
}> {
  if (!isNorthlinePublicDemoDeployed()) {
    return { removed: 0, usersRemoved: 0, finished: true };
  }
  assertNorthlineSandboxDatabase();

  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not configured");
  const client = neon(url);

  const stopAt = Date.now() + budgetMs;
  const cutoff = new Date(Date.now() - idleCutoffMs()).toISOString();
  let removed = 0;
  let usersRemoved = 0;

  while (Date.now() < stopAt) {
    const stale = (await client`
      SELECT id, org_id
      FROM northline_public_demo_instances
      WHERE last_seen_at < ${cutoff}::timestamptz AND org_slug LIKE 'nlp-%'
      ORDER BY last_seen_at
      LIMIT ${COPIES_PER_BATCH}
    `) as { id: string; org_id: string }[];
    if (stale.length === 0) break;

    const ids = stale.map((row) => row.id);
    const orgIds = stale.map((row) => row.org_id);
    await client.transaction((txn) => [
      // Jobs first: they block deleting the client companies under them.
      txn`DELETE FROM jobs WHERE org_id = ANY(${orgIds}::uuid[])`,
      txn`DELETE FROM northline_public_demo_instances WHERE id = ANY(${ids}::text[])`,
      txn`DELETE FROM organizations WHERE id = ANY(${orgIds}::uuid[])`,
      txn`DELETE FROM northline_sandbox_workspace WHERE id = ANY(${ids}::text[])`,
    ]);
    removed += stale.length;
  }

  while (Date.now() < stopAt) {
    // Matched by the copy id in the address (morgan.<id>@northline.test), not a
    // list of names, so people added to the sample data are covered too.
    const gone = await client`
      DELETE FROM users WHERE id IN (
        SELECT u.id FROM users u
        WHERE u.email ~ '\\.[0-9a-f]{16}@[a-z0-9]+\\.test$'
        AND NOT EXISTS (
          SELECT 1 FROM northline_public_demo_instances i
          WHERE i.id = substring(u.email from '\\.([0-9a-f]{16})@')
        )
        AND NOT EXISTS (
          SELECT 1 FROM org_memberships m WHERE m.user_id = u.id
        )
        LIMIT ${USERS_PER_BATCH}
      )
      RETURNING id
    `;
    usersRemoved += gone.length;
    if (gone.length < USERS_PER_BATCH) {
      return { removed, usersRemoved, finished: true };
    }
  }

  return { removed, usersRemoved, finished: false };
}
