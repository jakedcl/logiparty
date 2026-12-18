import { neon } from "@neondatabase/serverless";
import { eq } from "drizzle-orm";
import { connectLocalPostgres } from "@/lib/db/connect-local-postgres";
import { isLocalPostgresDatabaseUrl } from "@/lib/db/local-database-url";
import { db } from "@/lib/db";
import { northlinePublicDemoInstances } from "@/lib/db/schema";
import { seedOrg } from "@/lib/db/seed";
import { seedNorthlineCommercial, seedNorthlineRich } from "@/lib/db/seed-northline";
import { NORTHLINE_FIXTURE_REFERENCE } from "@/lib/northline-sandbox/fixture";
import { northlinePublicDemoOrgNeedsRecovery } from "@/lib/northline-sandbox/demo-health";
import { resetNorthlinePublicDemoInstance } from "@/lib/northline-sandbox/reset-instance";
import {
  assertNorthlineSandboxDatabase,
  buildPublicDemoSeedOrg,
  instanceScopedEmail,
  newPublicDemoInstanceId,
  isNorthlinePublicDemoDeployed,
  publicDemoOrgSlug,
} from "@/lib/northline-sandbox/public-demo";
import {
  createQueryRecorder,
  type CapturedQuery,
} from "@/lib/northline-sandbox/seed-recorder";

export type ProvisionedPublicDemo = {
  instanceId: string;
  orgSlug: string;
  orgId: string;
  defaultPersonaEmail: string;
};

async function flushProvisionTransaction(
  url: string,
  captured: CapturedQuery[],
  instanceId: string,
  orgSlug: string,
  referenceIso: string
): Promise<string> {
  if (isLocalPostgresDatabaseUrl(url)) {
    const { pool } = await connectLocalPostgres(url);
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      for (const q of captured) {
        await client.query(q.text, q.params);
      }
      await client.query(
        `INSERT INTO northline_sandbox_workspace (id, simulated_at, reset_generation)
         VALUES ($1, $2::timestamptz, 1)
         ON CONFLICT (id) DO NOTHING`,
        [instanceId, referenceIso]
      );
      const orgRes = await client.query<{ org_id: string }>(
        `INSERT INTO northline_public_demo_instances (id, org_id, org_slug, last_seen_at)
         SELECT $1, o.id, $2, now()
         FROM organizations o
         WHERE o.slug = $2
         RETURNING org_id`,
        [instanceId, orgSlug]
      );
      await client.query("COMMIT");
      const orgId = orgRes.rows[0]?.org_id;
      if (!orgId) throw new Error("Failed to provision public demo org");
      return orgId;
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  }

  const client = neon(url);
  const results = await client.transaction((txn) => [
    ...captured.map((q) => txn.query(q.text, q.params)),
    txn`
      INSERT INTO northline_sandbox_workspace (id, simulated_at, reset_generation)
      VALUES (${instanceId}, ${referenceIso}::timestamptz, 1)
      ON CONFLICT (id) DO NOTHING
    `,
    txn`
      INSERT INTO northline_public_demo_instances (id, org_id, org_slug, last_seen_at)
      SELECT ${instanceId}, o.id, ${orgSlug}, now()
      FROM organizations o
      WHERE o.slug = ${orgSlug}
      RETURNING org_id
    `,
  ]);
  const inserted = results[results.length - 1] as Array<{ org_id: string }>;
  const orgId = inserted[0]?.org_id;
  if (!orgId) throw new Error("Failed to provision public demo org");
  return orgId;
}

async function seedInstanceOrg(
  instanceId: string,
  passwordHash: string
): Promise<{ orgId: string; orgSlug: string }> {
  const org = buildPublicDemoSeedOrg(instanceId);
  const scope = {
    slug: org.slug,
    email: (base: string) => instanceScopedEmail(base, instanceId),
  };

  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not configured");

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
  const orgId = await flushProvisionTransaction(
    url,
    captured.queries,
    instanceId,
    org.slug,
    referenceIso
  );
  return { orgId, orgSlug: org.slug };
}

export async function provisionNorthlinePublicDemo(
  passwordHash: string,
  existingInstanceId?: string | null
): Promise<ProvisionedPublicDemo> {
  if (!isNorthlinePublicDemoDeployed()) {
    throw new Error("Public Northline demo is not configured on this host");
  }
  assertNorthlineSandboxDatabase();

  if (existingInstanceId && db) {
    const [row] = await db
      .select()
      .from(northlinePublicDemoInstances)
      .where(eq(northlinePublicDemoInstances.id, existingInstanceId))
      .limit(1);
    if (row) {
      const needsRecovery = await northlinePublicDemoOrgNeedsRecovery(row.orgId);
      if (needsRecovery) {
        await resetNorthlinePublicDemoInstance(
          row.id,
          row.orgSlug,
          passwordHash
        );
        const [refreshed] = await db
          .select()
          .from(northlinePublicDemoInstances)
          .where(eq(northlinePublicDemoInstances.id, existingInstanceId))
          .limit(1);
        if (!refreshed) {
          throw new Error("Public demo instance missing after re-seed");
        }
        await db
          .update(northlinePublicDemoInstances)
          .set({ lastSeenAt: new Date() })
          .where(eq(northlinePublicDemoInstances.id, existingInstanceId));
        return {
          instanceId: refreshed.id,
          orgSlug: refreshed.orgSlug,
          orgId: refreshed.orgId,
          defaultPersonaEmail: instanceScopedEmail(
            "morgan@northline.test",
            refreshed.id
          ),
        };
      }

      await db
        .update(northlinePublicDemoInstances)
        .set({ lastSeenAt: new Date() })
        .where(eq(northlinePublicDemoInstances.id, existingInstanceId));
      return {
        instanceId: row.id,
        orgSlug: row.orgSlug,
        orgId: row.orgId,
        defaultPersonaEmail: instanceScopedEmail(
          "morgan@northline.test",
          row.id
        ),
      };
    }
  }

  const instanceId = newPublicDemoInstanceId();
  const { orgId, orgSlug } = await seedInstanceOrg(instanceId, passwordHash);
  return {
    instanceId,
    orgSlug,
    orgId,
    defaultPersonaEmail: instanceScopedEmail(
      "morgan@northline.test",
      instanceId
    ),
  };
}

export async function touchPublicDemoInstance(instanceId: string): Promise<void> {
  if (!db || !isNorthlinePublicDemoDeployed()) return;
  await db
    .update(northlinePublicDemoInstances)
    .set({ lastSeenAt: new Date() })
    .where(eq(northlinePublicDemoInstances.id, instanceId));
}

export async function resolvePublicDemoOrgSlug(
  instanceId: string
): Promise<string | null> {
  if (!db) return publicDemoOrgSlug(instanceId);
  const [row] = await db
    .select({ orgSlug: northlinePublicDemoInstances.orgSlug })
    .from(northlinePublicDemoInstances)
    .where(eq(northlinePublicDemoInstances.id, instanceId))
    .limit(1);
  return row?.orgSlug ?? null;
}