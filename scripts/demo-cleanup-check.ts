/**
 * Checks that demo cleanup removes idle visitor copies and every sample user
 * they leave behind, and nothing else. Local Postgres only (see db-checks.sh).
 */
import assert from "node:assert/strict";
import { neon } from "@neondatabase/serverless";
import { isLocalPostgresDatabaseUrl } from "../lib/db/local-database-url";

const url = process.env.DATABASE_URL ?? "";
if (!isLocalPostgresDatabaseUrl(url)) {
  throw new Error("DATABASE_URL must be a throwaway local Postgres");
}
process.env.NEXT_PUBLIC_NORTHLINE_PUBLIC_DEMO_HOST = "northline-demo.localhost";
process.env.NORTHLINE_SANDBOX_DATABASE = "1";
delete process.env.NORTHLINE_PUBLIC_DEMO_IDLE_HOURS;

async function main() {
  const { provisionNorthlinePublicDemo } = await import(
    "../lib/northline-sandbox/provision"
  );
  const { cleanupIdleNorthlinePublicDemos } = await import(
    "../lib/northline-sandbox/cleanup"
  );
  const sql = neon(url);
  const usersLike = async (pattern: string) =>
    (await sql`SELECT 1 FROM users WHERE email LIKE ${pattern}`).length;

  await cleanupIdleNorthlinePublicDemos();
  const before = await sql`SELECT id FROM organizations`;

  const idle = await provisionNorthlinePublicDemo("x");
  const active = await provisionNorthlinePublicDemo("x");
  const seededUsers = await usersLike(`%.${idle.instanceId}@%`);
  assert.ok(seededUsers > 14, "a copy seeds its own sample users");
  await sql`
    UPDATE northline_public_demo_instances
    SET last_seen_at = now() - interval '3 hours' WHERE id = ${idle.instanceId}
  `;
  // A leftover from a copy deleted long ago, and a real person.
  const real = `real-${Date.now()}@example.com`;
  await sql`
    INSERT INTO users (email, password_hash, first_name, last_name) VALUES
      ('old.00000000deadbeef@luna.test', 'x', 'Old', 'Leftover'),
      (${real}, 'x', 'Real', 'Person')
  `;

  const noTime = await cleanupIdleNorthlinePublicDemos({ budgetMs: 0 });
  assert.deepEqual(noTime, { removed: 0, usersRemoved: 0, finished: false });

  const result = await cleanupIdleNorthlinePublicDemos();
  assert.deepEqual(result, {
    removed: 1,
    usersRemoved: seededUsers + 1,
    finished: true,
  });
  assert.equal(await usersLike(`%.${idle.instanceId}@%`), 0);
  assert.equal(await usersLike(`%.${active.instanceId}@%`), seededUsers);
  assert.equal(await usersLike(real), 1, "ordinary users stay");
  const after = await sql`SELECT id FROM organizations`;
  assert.equal(after.length, before.length + 1, "only the idle copy is gone");

  await sql`UPDATE northline_public_demo_instances SET last_seen_at = 'epoch' WHERE id = ${active.instanceId}`;
  await cleanupIdleNorthlinePublicDemos();
  await sql`DELETE FROM users WHERE email = ${real}`;
  console.log("OK: demo cleanup removes idle copies and their users only");
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
