/** Runs the real acceptInvite against in-memory Postgres with the real migrations. */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { after, before, beforeEach, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { drizzle } from "drizzle-orm/pglite";
import { ModuleKind, transpileModule } from "typescript";
import { postAuthPath } from "@/lib/auth/redirect";
import * as schema from "@/lib/db/schema";

const ORG = "00000000-0000-4000-8000-000000000001";
const ACME = "00000000-0000-4000-8000-000000000002";
const ANA = "00000000-0000-4000-8000-000000000003";

let pg: PGlite;
let accept: (form: FormData) => Promise<unknown>;

before(async () => {
  pg = new PGlite({ extensions: { pg_trgm } });
  const dir = path.join(process.cwd(), "lib/db/migrations");
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    await pg.exec(readFileSync(path.join(dir, file), "utf8"));
  }
  const db = Object.assign(drizzle(pg, { schema }), {
    batch: async (statements: PromiseLike<unknown>[]) => {
      for (const statement of statements) await statement;
    },
  });
  const file = path.join(process.cwd(), "lib/actions/invites.ts");
  const { outputText } = transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { module: ModuleKind.CommonJS },
  });
  const nativeRequire = createRequire(import.meta.url);
  const loaded = { exports: {} as { acceptInvite: typeof accept } };
  new Function("require", "module", "exports", outputText)(
    (name: string) => {
      if (name === "@/lib/db") return { db };
      if (name === "@/lib/db/schema") return schema;
      return name.startsWith("@/") ? {} : nativeRequire(name);
    },
    loaded,
    loaded.exports
  );
  accept = loaded.exports.acceptInvite;
});

after(() => pg.close());

beforeEach(() =>
  pg.exec(`
    DELETE FROM organizations; DELETE FROM users;
    INSERT INTO organizations (id, slug, name) VALUES ('${ORG}', 'one', 'One');
    INSERT INTO client_companies (id, org_id, name) VALUES ('${ACME}', '${ORG}', 'Acme');
    INSERT INTO users (id, email, first_name, password_hash) VALUES ('${ANA}', 'ana@example.test', 'Ana', 'x');`)
);

async function acceptAs(token: string, role: string, company: string | null) {
  await pg.query(
    `INSERT INTO invites (org_id, email, token, expires_at, ${role}, client_company_id)
     VALUES ($1, 'ana@example.test', $2, now() + interval '1 day', true, $3)`,
    [ORG, token, company]
  );
  const form = new FormData();
  for (const [k, v] of Object.entries({ token, firstName: "Ana", lastName: "Diaz" })) form.set(k, v);
  await accept(form);
}

const roles = async () =>
  (
    await pg.query(
      `SELECT is_org_admin AS "isOrgAdmin", is_manager AS "isManager", is_staff AS "isStaff", is_client AS "isClient" FROM org_memberships`
    )
  ).rows;

test("a client invite keeps an admin's roles and lands them in the dashboard", async () => {
  await pg.exec(
    `INSERT INTO org_memberships (org_id, user_id, is_org_admin) VALUES ('${ORG}', '${ANA}', true)`
  );
  await acceptAs("a", "is_client", ACME);
  const [row] = await roles();
  assert.deepEqual(row, { isOrgAdmin: true, isManager: false, isStaff: false, isClient: true });
  assert.equal(postAuthPath(row as object), "/dashboard");
});

test("a staff invite keeps a client's portal access", async () => {
  await acceptAs("a", "is_client", ACME);
  assert.equal(postAuthPath((await roles())[0] as object), "/portal");
  await acceptAs("b", "is_staff", null);
  assert.deepEqual(await roles(), [
    { isOrgAdmin: false, isManager: false, isStaff: true, isClient: true },
  ]);
});

test("a second invite to the same company works and is used up", async () => {
  await acceptAs("a", "is_client", ACME);
  await acceptAs("b", "is_client", ACME);
  const { rows } = await pg.query("SELECT 1 FROM client_users");
  assert.equal(rows.length, 1);
  const open = await pg.query("SELECT 1 FROM invites WHERE accepted_at IS NULL");
  assert.equal(open.rows.length, 0);
});
