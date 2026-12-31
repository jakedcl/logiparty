/**
 * Two people acting at the same moment, on real Postgres connections (the unit
 * tests use one connection, so they can't race). Local only, see db-checks.sh.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { isLocalPostgresDatabaseUrl } from "../lib/db/local-database-url";

const url = process.env.DATABASE_URL ?? "";
if (!isLocalPostgresDatabaseUrl(url)) {
  throw new Error("DATABASE_URL must be a throwaway local Postgres");
}
const ROUNDS = 25;

async function main() {
  const { db, withOrgQueries } = await import("../lib/db");
  const { updateRolesBatch } = await import("../lib/team/offboarding");
  const { reviewTimeOffBatch } = await import("../lib/team/time-off-review");
  const sql = neon(url);
  const orgId = randomUUID();
  const people = [randomUUID(), randomUUID()];
  await sql`INSERT INTO organizations (id, slug, name)
    VALUES (${orgId}, ${"race-" + orgId.slice(0, 8)}, 'Race')`;
  for (const id of people) {
    await sql`INSERT INTO users (id, email) VALUES (${id}, ${id + "@example.com"})`;
    await sql`INSERT INTO org_memberships (org_id, user_id, is_org_admin)
      VALUES (${orgId}, ${id}, true)`;
  }

  try {
    const members = await sql`SELECT id FROM org_memberships WHERE org_id = ${orgId}`;
    for (let i = 0; i < ROUNDS; i++) {
      await sql`UPDATE org_memberships SET is_org_admin = true WHERE org_id = ${orgId}`;
      // Both admins read "two admins", then each takes the other's role away.
      const results = await Promise.all(
        members.map(({ id }) =>
          db!.batch(
            updateRolesBatch(db!, {
              orgId,
              membershipId: id,
              current: { isOrgAdmin: true, isClient: false },
              next: { isOrgAdmin: false, isManager: true, isStaff: false },
            })
          )
        )
      );
      const changed = results.filter(
        (r) => (r[1] as { rows: unknown[] }).rows.length === 1
      );
      assert.equal(changed.length, 1, "one demotion wins");
      const admins = await sql`SELECT 1 FROM org_memberships
        WHERE org_id = ${orgId} AND is_org_admin`;
      assert.equal(admins.length, 1, "one admin is left");
    }

    for (let i = 0; i < ROUNDS; i++) {
      const requestId = randomUUID();
      await sql`INSERT INTO availability_requests (id, org_id, user_id, start_time, end_time)
        VALUES (${requestId}, ${orgId}, ${people[0]}, now(), now() + interval '1 day')`;
      const statuses = ["Approved", "Denied"] as const;
      const results = await Promise.all(
        statuses.map((status, n) =>
          withOrgQueries(orgId, (database) =>
            reviewTimeOffBatch(database, {
              orgId,
              actorId: people[n],
              requestId,
              requesterId: people[0],
              status,
            })
          )
        )
      );
      const winners = statuses.filter((_, n) => (results[n][2] as unknown[]).length);
      assert.equal(winners.length, 1, "one answer wins");
      const [row] = await sql`SELECT status FROM availability_requests WHERE id = ${requestId}`;
      assert.equal(row.status, winners[0]);
      const logs = await sql`SELECT action FROM activity_logs WHERE entity_id = ${requestId}`;
      assert.deepEqual(logs, [{ action: `${winners[0]} availability request` }]);
    }
  } finally {
    await sql`DELETE FROM organizations WHERE id = ${orgId}`;
    await sql`DELETE FROM users WHERE id = ANY(${people})`;
  }
  console.log("Race checks passed.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
