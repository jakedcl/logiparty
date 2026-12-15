import { neon } from "@neondatabase/serverless";
import { seedOrg } from "@/lib/db/seed";
import { seedNorthlineCommercial, seedNorthlineRich } from "@/lib/db/seed-northline";
import { NORTHLINE_FIXTURE_REFERENCE } from "@/lib/northline-sandbox/fixture";
import {
  assertNorthlineSandboxDatabase,
  buildPublicDemoSeedOrg,
  instanceScopedEmail,
} from "@/lib/northline-sandbox/public-demo";
import { createQueryRecorder } from "@/lib/northline-sandbox/seed-recorder";

const RESET_LOCK_KEY = "logiparty:northline-public-demo-reset";

export async function resetNorthlinePublicDemoInstance(
  instanceId: string,
  orgSlug: string,
  passwordHash: string
): Promise<{ resetGeneration: number; simulatedAt: Date }> {
  assertNorthlineSandboxDatabase();
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not configured");

  const org = buildPublicDemoSeedOrg(instanceId);
  const scope = {
    slug: orgSlug,
    email: (base: string) => instanceScopedEmail(base, instanceId),
  };

  const captured = createQueryRecorder();
  await seedOrg(captured.recorder, org, passwordHash);
  await seedNorthlineRich(
    captured.recorder,
    passwordHash,
    NORTHLINE_FIXTURE_REFERENCE,
    scope
  );
  await seedNorthlineCommercial(
    captured.recorder,
    NORTHLINE_FIXTURE_REFERENCE,
    scope
  );

  const referenceIso = NORTHLINE_FIXTURE_REFERENCE.toISOString();
  const client = neon(url);
  const lockKey = `${RESET_LOCK_KEY}:${instanceId}`;

  const results = await client.transaction((txn) => [
    txn`SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`,
    txn`
      DELETE FROM jobs j
      USING organizations o
      WHERE j.org_id = o.id AND o.slug = ${orgSlug}
    `,
    txn`DELETE FROM organizations WHERE slug = ${orgSlug}`,
    ...captured.queries.map((q) => txn.query(q.text, q.params)),
    txn`
      INSERT INTO northline_sandbox_workspace (id, simulated_at, reset_generation)
      VALUES (${instanceId}, ${referenceIso}::timestamptz, 1)
      ON CONFLICT (id) DO NOTHING
    `,
    txn`
      UPDATE northline_sandbox_workspace
      SET
        simulated_at = ${referenceIso}::timestamptz,
        reset_generation = reset_generation + 1,
        updated_at = now()
      WHERE id = ${instanceId}
      RETURNING reset_generation, simulated_at
    `,
    txn`
      INSERT INTO northline_public_demo_instances (id, org_id, org_slug, last_seen_at)
      SELECT ${instanceId}, o.id, ${orgSlug}, now()
      FROM organizations o
      WHERE o.slug = ${orgSlug}
      ON CONFLICT (id) DO UPDATE SET
        org_id = EXCLUDED.org_id,
        org_slug = EXCLUDED.org_slug,
        last_seen_at = EXCLUDED.last_seen_at
    `,
  ]);

  const rows = results[results.length - 2] as Array<{
    reset_generation: string | number;
    simulated_at: string | Date;
  }>;
  const row = rows[0];
  if (!row) throw new Error("Sandbox workspace row missing");
  return {
    resetGeneration: Number(row.reset_generation),
    simulatedAt: new Date(row.simulated_at),
  };
}