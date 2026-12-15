/**
 * FK ordering for public-demo wipe paths. Uses in-memory Postgres (PGLite).
 */
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeEach, describe, it } from "node:test";

const ORG_ID = "11111111-1111-4111-8111-111111111111";
const CC_ID = "22222222-2222-4222-8222-222222222222";
const JOB_ID = "33333333-3333-4333-8333-333333333333";
const NEW_ORG_ID = "44444444-4444-4444-8444-444444444444";
const INSTANCE_ID = "testinstance0001";
const ORG_SLUG = "nlp-test";

const SCHEMA = `
CREATE TABLE organizations (
  id uuid PRIMARY KEY,
  slug text NOT NULL UNIQUE
);
CREATE TABLE client_companies (
  id uuid PRIMARY KEY,
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name text NOT NULL
);
CREATE TABLE jobs (
  id uuid PRIMARY KEY,
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  client_company_id uuid NOT NULL REFERENCES client_companies(id) ON DELETE RESTRICT,
  name text NOT NULL
);
CREATE TABLE northline_public_demo_instances (
  id text PRIMARY KEY,
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  org_slug text NOT NULL UNIQUE,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
`;

async function seedVisitorCopy(db: PGlite) {
  await db.exec(SCHEMA);
  await db.query(`INSERT INTO organizations (id, slug) VALUES ($1, $2)`, [
    ORG_ID,
    ORG_SLUG,
  ]);
  await db.query(
    `INSERT INTO client_companies (id, org_id, name) VALUES ($1, $2, 'Summit')`,
    [CC_ID, ORG_ID]
  );
  await db.query(
    `INSERT INTO jobs (id, org_id, client_company_id, name) VALUES ($1, $2, $3, 'Campus Pop-Up')`,
    [JOB_ID, ORG_ID, CC_ID]
  );
  await db.query(
    `INSERT INTO northline_public_demo_instances (id, org_id, org_slug)
     VALUES ($1, $2, $3)`,
    [INSTANCE_ID, ORG_ID, ORG_SLUG]
  );
}

describe("public demo org wipe FK ordering", () => {
  let db: PGlite;

  beforeEach(() => {
    db = new PGlite();
  });

  afterEach(async () => {
    await db.close();
  });

  it("cascades org delete through jobs in Postgres (jobs-first still used in app)", async () => {
    await seedVisitorCopy(db);
    await db.query(`DELETE FROM organizations WHERE id = $1`, [ORG_ID]);
    const jobs = await db.query(`SELECT 1 FROM jobs`);
    assert.equal(jobs.rows.length, 0);
  });

  it("cleanup path deletes jobs before org and drops the instance row", async () => {
    await seedVisitorCopy(db);
    await db.query(
      `DELETE FROM jobs j USING organizations o WHERE j.org_id = o.id AND o.id = $1::uuid`,
      [ORG_ID]
    );
    await db.query(`DELETE FROM organizations WHERE id = $1`, [ORG_ID]);
    const instances = await db.query(
      `SELECT 1 FROM northline_public_demo_instances WHERE id = $1`,
      [INSTANCE_ID]
    );
    assert.equal(instances.rows.length, 0);
  });

  it("reset relinks the same instance id after org reseed", async () => {
    await seedVisitorCopy(db);
    await db.query(
      `DELETE FROM jobs j USING organizations o WHERE j.org_id = o.id AND o.slug = $1`,
      [ORG_SLUG]
    );
    await db.query(`DELETE FROM organizations WHERE slug = $1`, [ORG_SLUG]);
    await db.query(`INSERT INTO organizations (id, slug) VALUES ($1, $2)`, [
      NEW_ORG_ID,
      ORG_SLUG,
    ]);
    await db.query(
      `
      INSERT INTO northline_public_demo_instances (id, org_id, org_slug, last_seen_at)
      SELECT $1, o.id, $2, now()
      FROM organizations o
      WHERE o.slug = $2
      ON CONFLICT (id) DO UPDATE SET
        org_id = EXCLUDED.org_id,
        org_slug = EXCLUDED.org_slug,
        last_seen_at = EXCLUDED.last_seen_at
      `,
      [INSTANCE_ID, ORG_SLUG]
    );
    const row = await db.query<{ org_id: string }>(
      `SELECT org_id FROM northline_public_demo_instances WHERE id = $1`,
      [INSTANCE_ID]
    );
    assert.equal(row.rows[0]!.org_id, NEW_ORG_ID);
  });
});