import { neon } from "@neondatabase/serverless";
import { NORTHLINE, seedOrg } from "@/lib/db/seed";
import { seedNorthlineCommercial, seedNorthlineRich } from "@/lib/db/seed-northline";
import { NORTHLINE_FIXTURE_REFERENCE } from "@/lib/northline-sandbox/fixture";

const RESET_LOCK_KEY = "logiparty:northline-sandbox-reset";
const NORTHLINE_SLUG = "northline";
const WORKSPACE_ID = "default";

type CapturedQuery = { text: string; params: unknown[] };

/**
 * Tagged-template stand-in for the seed helpers' `sql`. Instead of running each
 * statement, it records the SQL text and parameters so the whole reset can run
 * later as one transaction. The seed helpers never read query results.
 */
function createQueryRecorder(captured: CapturedQuery[]) {
  return async (strings: TemplateStringsArray, ...values: unknown[]) => {
    let text = strings[0] ?? "";
    values.forEach((_, i) => {
      text += `$${i + 1}${strings[i + 1] ?? ""}`;
    });
    captured.push({ text, params: values });
    return [];
  };
}

/**
 * Northline-only fixture restore. The wipe, the fixture reload, and the
 * workspace clock/reset-generation bump run in one database transaction guarded
 * by a transaction-scoped advisory lock, so concurrent resets run one after
 * another and a failure partway leaves the workspace as it was.
 */
export async function resetNorthlineSandboxWorkspace(
  passwordHash: string
): Promise<{ resetGeneration: number; simulatedAt: Date }> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not configured");
  const client = neon(url);

  const captured: CapturedQuery[] = [];
  const recorder = createQueryRecorder(captured);
  await seedOrg(recorder, NORTHLINE, passwordHash);
  await seedNorthlineRich(recorder, passwordHash, NORTHLINE_FIXTURE_REFERENCE);
  await seedNorthlineCommercial(recorder, NORTHLINE_FIXTURE_REFERENCE);

  const referenceIso = NORTHLINE_FIXTURE_REFERENCE.toISOString();

  const results = await client.transaction((txn) => [
    txn`SELECT pg_advisory_xact_lock(hashtextextended(${RESET_LOCK_KEY}, 0))`,
    txn`
      DELETE FROM jobs j
      USING organizations o
      WHERE j.org_id = o.id AND o.slug = ${NORTHLINE_SLUG}
    `,
    txn`DELETE FROM organizations WHERE slug = ${NORTHLINE_SLUG}`,
    ...captured.map((q) => txn.query(q.text, q.params)),
    txn`
      INSERT INTO northline_sandbox_workspace (id, simulated_at, reset_generation)
      VALUES (${WORKSPACE_ID}, ${referenceIso}::timestamptz, 1)
      ON CONFLICT (id) DO NOTHING
    `,
    txn`
      UPDATE northline_sandbox_workspace
      SET
        simulated_at = ${referenceIso}::timestamptz,
        reset_generation = reset_generation + 1,
        updated_at = now()
      WHERE id = ${WORKSPACE_ID}
      RETURNING reset_generation, simulated_at
    `,
  ]);

  const rows = results[results.length - 1] as Array<{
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
