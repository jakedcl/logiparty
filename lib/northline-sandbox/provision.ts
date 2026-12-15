import { neon } from "@neondatabase/serverless";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { northlinePublicDemoInstances } from "@/lib/db/schema";
import { seedOrg } from "@/lib/db/seed";
import { seedNorthlineCommercial, seedNorthlineRich } from "@/lib/db/seed-northline";
import { NORTHLINE_FIXTURE_REFERENCE } from "@/lib/northline-sandbox/fixture";
import {
  assertNorthlineSandboxDatabase,
  buildPublicDemoSeedOrg,
  instanceScopedEmail,
  newPublicDemoInstanceId,
  isNorthlinePublicDemoDeployed,
  publicDemoOrgSlug,
} from "@/lib/northline-sandbox/public-demo";
import { createQueryRecorder } from "@/lib/northline-sandbox/seed-recorder";

export type ProvisionedPublicDemo = {
  instanceId: string;
  orgSlug: string;
  orgId: string;
  defaultPersonaEmail: string;
};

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
  const client = neon(url);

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
  const results = await client.transaction((txn) => [
    ...captured.queries.map((q) => txn.query(q.text, q.params)),
    txn`
      INSERT INTO northline_sandbox_workspace (id, simulated_at, reset_generation)
      VALUES (${instanceId}, ${referenceIso}::timestamptz, 1)
      ON CONFLICT (id) DO NOTHING
    `,
    txn`
      INSERT INTO northline_public_demo_instances (id, org_id, org_slug, last_seen_at)
      SELECT ${instanceId}, o.id, ${org.slug}, now()
      FROM organizations o
      WHERE o.slug = ${org.slug}
      RETURNING org_id
    `,
  ]);

  const inserted = results[results.length - 1] as Array<{ org_id: string }>;
  const orgId = inserted[0]?.org_id;
  if (!orgId) throw new Error("Failed to provision public demo org");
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