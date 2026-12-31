/**
 * Runs the real removal actions against in-memory Postgres (PGLite) with the
 * real migrations, and checks what a removed or changed session may still do.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { after, before, beforeEach, describe, it } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { drizzle } from "drizzle-orm/pglite";
import type { Session } from "next-auth";
import { ModuleKind, transpileModule } from "typescript";
import * as liveSession from "@/lib/auth/live-session";
import * as permissions from "@/lib/auth/permissions";
import * as schema from "@/lib/db/schema";
import * as membershipRoles from "./membership-roles";
import * as offboarding from "./offboarding";
import { memberRemovalMessage } from "./removal-message";

const nativeRequire = createRequire(import.meta.url);
type Action = (...args: unknown[]) => Promise<unknown>;

function load(file: string, dependencies: Record<string, unknown>) {
  const filename = path.join(process.cwd(), file);
  const { outputText } = transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { module: ModuleKind.CommonJS },
    fileName: filename,
  });
  const loaded = { exports: {} as Record<string, Action> };
  new Function("require", "module", "exports", outputText)(
    (name: string) => {
      if (Object.hasOwn(dependencies, name)) return dependencies[name];
      if (name.startsWith("@/")) return {};
      return nativeRequire(name);
    },
    loaded,
    loaded.exports
  );
  return loaded.exports;
}

const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const ORG = uuid(1);
const OTHER_ORG = uuid(2);
const ACME = uuid(11);
const BOLT = uuid(12);
const USERS = {
  admin: uuid(101),
  admin2: uuid(102),
  manager: uuid(103),
  crew: uuid(104),
  both: uuid(105),
  contact: uuid(106),
  outsider: uuid(107),
};
type Person = keyof typeof USERS;

let pg: PGlite;
let database: ReturnType<typeof drizzle> & { batch: unknown };

const rows = async <T>(query: string, params: unknown[] = []) =>
  (await pg.query<T>(query, params)).rows;
const membershipId = async (person: Person, orgId = ORG) =>
  (
    await rows<{ id: string }>(
      "SELECT id FROM org_memberships WHERE org_id = $1 AND user_id = $2",
      [orgId, USERS[person]]
    )
  )[0]?.id;

/** Same check as production: the current row decides, not the test. */
async function sessionFor(person: Person, orgId = ORG) {
  const [row] = await rows<Record<string, boolean>>(
    "SELECT * FROM org_memberships WHERE org_id = $1 AND user_id = $2",
    [orgId, USERS[person]]
  );
  return {
    user: {
      id: USERS[person],
      orgId,
      isOrgAdmin: row.is_org_admin,
      isManager: row.is_manager,
      isStaff: row.is_staff,
      isClient: row.is_client,
    },
  };
}

async function run(
  file: "team" | "clients",
  name: string,
  actor: Person,
  fields: Record<string, string>
) {
  const session = await sessionFor(actor);
  const actions = load(`lib/actions/${file}.ts`, {
    "@/lib/db": { db: database },
    "@/lib/db/schema": schema,
    "@/lib/auth/permissions": permissions,
    "@/lib/org/context": { requireSession: async () => session },
    "@/lib/team/membership-roles": membershipRoles,
    "@/lib/team/offboarding": offboarding,
    "next/cache": { revalidatePath: () => undefined },
  });
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return actions[name](form);
}

const removeMember = async (actor: Person, target: Person, orgId = ORG) =>
  run("team", "removeTeamMember", actor, {
    membershipId: await membershipId(target, orgId),
  });

async function removeContact(actor: Person, person: Person, companyId = ACME) {
  const [link] = await rows<{ id: string }>(
    "SELECT id FROM client_users WHERE user_id = $1 AND client_company_id = $2",
    [USERS[person], companyId]
  );
  return run("clients", "removeClientContact", actor, { clientUserId: link.id });
}

async function invite(token: string, email: string, extra = "") {
  await pg.exec(`INSERT INTO invites (org_id, email, token, expires_at ${extra ? ", is_client, client_company_id" : ", is_staff"})
    VALUES ('${ORG}', '${email}', '${token}', now() + interval '7 days', true ${extra ? `, '${extra}'` : ""})`);
}
const inviteIsLive = async (token: string) =>
  (
    await rows("SELECT 1 FROM invites WHERE token = $1 AND expires_at > now()", [
      token,
    ])
  ).length === 1;

before(async () => {
  pg = new PGlite({ extensions: { pg_trgm } });
  const dir = path.join(process.cwd(), "lib/db/migrations");
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    await pg.exec(readFileSync(path.join(dir, file), "utf8"));
  }
  database = Object.assign(drizzle(pg, { schema }), {
    batch: async (statements: PromiseLike<unknown>[]) => {
      await pg.exec("BEGIN");
      try {
        const results = [];
        for (const statement of statements) results.push(await statement);
        await pg.exec("COMMIT");
        return results;
      } catch (error) {
        await pg.exec("ROLLBACK");
        throw error;
      }
    },
  });
});

after(() => pg.close());

beforeEach(async () => {
  await pg.exec(`
    DELETE FROM jobs; DELETE FROM organizations; DELETE FROM users;
    INSERT INTO organizations (id, slug, name) VALUES
      ('${ORG}', 'one', 'One'), ('${OTHER_ORG}', 'two', 'Two');
    INSERT INTO users (id, email, first_name, password_hash) VALUES
      ${Object.entries(USERS)
        .map(([name, id]) => `('${id}', '${name}@example.test', '${name}', 'hash')`)
        .join(",")};
    INSERT INTO org_memberships (org_id, user_id, is_org_admin, is_manager, is_staff, is_client) VALUES
      ('${ORG}', '${USERS.admin}', true, false, false, false),
      ('${ORG}', '${USERS.manager}', false, true, false, false),
      ('${ORG}', '${USERS.crew}', false, false, true, false),
      ('${ORG}', '${USERS.both}', false, false, true, true),
      ('${ORG}', '${USERS.contact}', false, false, false, true),
      ('${OTHER_ORG}', '${USERS.crew}', false, false, true, false),
      ('${OTHER_ORG}', '${USERS.outsider}', false, false, true, false);
    INSERT INTO client_companies (id, org_id, name) VALUES
      ('${ACME}', '${ORG}', 'Acme'), ('${BOLT}', '${ORG}', 'Bolt');
    INSERT INTO client_users (org_id, client_company_id, user_id) VALUES
      ('${ORG}', '${ACME}', '${USERS.both}'),
      ('${ORG}', '${ACME}', '${USERS.contact}');
  `);
});

describe("removing a team member", () => {
  it("frees open work, keeps history, the user and their other orgs", async () => {
    const lead = USERS.crew;
    await pg.exec(`
      INSERT INTO jobs (id, org_id, client_company_id, name, status, load_in_end, load_out_end, job_lead_user_id) VALUES
        ('${uuid(201)}', '${ORG}', '${ACME}', 'Next week', 'upcoming', now() + interval '6 days', now() + interval '7 days', '${lead}'),
        ('${uuid(202)}', '${ORG}', '${ACME}', 'Under way', 'ready', now() - interval '1 day', now() + interval '1 day', NULL),
        ('${uuid(203)}', '${ORG}', '${ACME}', 'Done', 'completed', now() - interval '9 days', now() - interval '8 days', '${lead}'),
        ('${uuid(204)}', '${ORG}', '${ACME}', 'Over, not closed', 'ready', now() - interval '3 days', now() - interval '2 days', '${lead}');
      INSERT INTO job_assignments (job_id, org_id, user_id, phase, assigned_role)
        SELECT j.id, j.org_id, '${lead}', p.phase::assignment_phase, (enum_range(NULL::assignment_role))[1]
        FROM jobs j, (VALUES ('LoadIn'), ('LoadOut')) p(phase);
      INSERT INTO activity_logs (org_id, user_id, action, entity_type) VALUES ('${ORG}', '${lead}', 'Did a thing', 'job');
    `);
    await invite("again", "crew@example.test");
    await invite("someone-else", "new@example.test");

    const openJobs = await (async () => {
      const session = await sessionFor("manager");
      return load("lib/actions/team.ts", {
        "@/lib/db": { db: database },
        "@/lib/db/schema": schema,
        "@/lib/auth/permissions": permissions,
        "@/lib/org/context": { requireSession: async () => session },
        "@/lib/team/offboarding": offboarding,
      }).listOpenJobsByMember(ORG);
    })();
    assert.deepEqual(openJobs, { [lead]: ["Next week", "Under way"] });

    await removeMember("manager", "crew");

    assert.equal(await membershipId("crew"), undefined);
    assert.ok(await membershipId("crew", OTHER_ORG));
    assert.equal((await rows("SELECT 1 FROM users WHERE id = $1", [lead])).length, 1);
    assert.deepEqual(
      await rows(
        `SELECT j.name, a.phase::text FROM job_assignments a JOIN jobs j ON j.id = a.job_id ORDER BY 1, 2`
      ),
      [
        { name: "Done", phase: "LoadIn" },
        { name: "Done", phase: "LoadOut" },
        { name: "Over, not closed", phase: "LoadIn" },
        { name: "Over, not closed", phase: "LoadOut" },
        { name: "Under way", phase: "LoadIn" },
      ]
    );
    assert.deepEqual(
      await rows("SELECT name FROM jobs WHERE job_lead_user_id = $1 ORDER BY 1", [lead]),
      [{ name: "Done" }, { name: "Over, not closed" }]
    );
    assert.deepEqual(
      await rows("SELECT action FROM activity_logs ORDER BY created_at"),
      [{ action: "Did a thing" }, { action: 'Removed "crew" from the team' }]
    );
    assert.equal(await inviteIsLive("again"), false);
    assert.equal(await inviteIsLive("someone-else"), true);
  });

  it("leaves the portal open for someone who is also a client contact", async () => {
    await invite("staff-invite", "both@example.test");
    await invite("portal-invite", "both@example.test", BOLT);
    await removeMember("manager", "both");
    const { user } = await sessionFor("both");
    assert.deepEqual(
      [user.isOrgAdmin, user.isManager, user.isStaff, user.isClient],
      [false, false, false, true]
    );
    assert.equal(await inviteIsLive("staff-invite"), false);
    assert.equal(await inviteIsLive("portal-invite"), true);
  });

  it("refuses staff, clients, self, admins (as manager) and other tenants", async () => {
    await assert.rejects(removeMember("crew", "manager"), /Forbidden/);
    await assert.rejects(removeMember("contact", "manager"), /Forbidden/);
    await assert.rejects(removeMember("manager", "manager"), /cannot remove yourself/);
    await assert.rejects(removeMember("admin", "admin"), /cannot remove yourself/);
    await assert.rejects(removeMember("manager", "admin"), /Forbidden/);
    await assert.rejects(removeMember("admin", "outsider", OTHER_ORG), /Forbidden/);
    await assert.rejects(removeMember("admin", "contact"), /Forbidden/);
    assert.equal((await rows("SELECT 1 FROM org_memberships")).length, 7);
  });

  it("never removes the last admin, even when the check before it was stale", async () => {
    const args = (actorId: string, person: "admin" | "admin2", id: string) => ({
      orgId: ORG,
      actorId,
      target: {
        membershipId: id,
        userId: USERS[person],
        email: `${person}@example.test`,
        name: person,
        isOrgAdmin: true,
        isClient: false,
      },
    });
    await pg.exec(
      `INSERT INTO org_memberships (org_id, user_id, is_org_admin) VALUES ('${ORG}', '${USERS.admin2}', true)`
    );
    await invite("admin-invite", "admin2@example.test");
    const ids = [await membershipId("admin"), await membershipId("admin2")];
    const batch = (database as unknown as { batch: (s: unknown) => Promise<unknown> }).batch;
    const db = database as never;
    // Both admins passed the check, then removed each other.
    await batch(offboarding.removeStaffAccessBatch(db, args(USERS.admin2, "admin", ids[0])));
    await batch(offboarding.removeStaffAccessBatch(db, args(USERS.admin, "admin2", ids[1])));
    assert.equal(await membershipId("admin"), undefined);
    assert.equal(await membershipId("admin2"), ids[1]);
    assert.equal(await inviteIsLive("admin-invite"), true, "nothing else was written");
    assert.equal((await rows("SELECT 1 FROM activity_logs")).length, 1);
  });
});

describe("changing roles", () => {
  const change = async (actor: Person, target: Person, role: string) =>
    run("team", "updateMembershipRoles", actor, {
      membershipId: await membershipId(target),
      [role]: "on",
    });

  it("saves new roles and keeps portal access", async () => {
    await change("admin", "both", "isManager");
    const { user } = await sessionFor("both");
    assert.deepEqual(
      [user.isOrgAdmin, user.isManager, user.isStaff, user.isClient],
      [false, true, false, true]
    );
    await assert.rejects(change("admin", "admin", "isManager"), /last organization admin/);
    await assert.rejects(change("manager", "crew", "isOrgAdmin"), /Forbidden/);
  });

  it("writes nothing when the check before it was stale", async () => {
    const update = async (person: Person, isOrgAdmin: boolean) => {
      const batch = (database as unknown as { batch: (s: unknown) => Promise<unknown[]> }).batch;
      const results = await batch(
        offboarding.updateRolesBatch(database as never, {
          orgId: ORG,
          membershipId: await membershipId(person),
          current: { isOrgAdmin, isClient: false },
          next: { isOrgAdmin: false, isManager: false, isStaff: true },
        })
      );
      return (results[1] as { rows: unknown[] }).rows.length;
    };
    assert.equal(await update("admin", true), 0, "the only admin");
    assert.equal(await update("admin", false), 0, "became an admin meanwhile");
    assert.equal((await sessionFor("admin")).user.isOrgAdmin, true);
    assert.equal(await update("manager", false), 1);
  });
});

describe("removing a client contact", () => {
  it("closes the portal with their last company and cancels invites", async () => {
    await pg.exec(
      `INSERT INTO client_users (org_id, client_company_id, user_id) VALUES ('${ORG}', '${BOLT}', '${USERS.contact}')`
    );
    await invite("acme", "contact@example.test", ACME);
    await invite("bolt", "contact@example.test", BOLT);
    await removeContact("manager", "contact", ACME);
    assert.equal((await sessionFor("contact")).user.isClient, true);
    assert.equal(await inviteIsLive("acme"), false);
    assert.equal(await inviteIsLive("bolt"), true);

    await removeContact("manager", "contact", BOLT);
    assert.equal(await membershipId("contact"), undefined);
    assert.equal(await inviteIsLive("bolt"), false);
    assert.equal(
      (await rows("SELECT 1 FROM users WHERE id = $1", [USERS.contact])).length,
      1
    );
  });

  it("keeps staff roles", async () => {
    await removeContact("manager", "both");
    const { user } = await sessionFor("both");
    assert.deepEqual([user.isStaff, user.isClient], [true, false]);
  });

  it("refuses staff, clients, self and other tenants", async () => {
    await assert.rejects(removeContact("crew", "contact"), /Forbidden/);
    await assert.rejects(removeContact("contact", "contact"), /Forbidden/);
    await pg.exec(`
      UPDATE org_memberships SET is_manager = true WHERE user_id = '${USERS.both}';
      INSERT INTO client_companies (id, org_id, name) VALUES ('${uuid(13)}', '${OTHER_ORG}', 'Theirs');
      INSERT INTO client_users (org_id, client_company_id, user_id) VALUES ('${OTHER_ORG}', '${uuid(13)}', '${USERS.outsider}');
    `);
    await assert.rejects(removeContact("both", "both"), /cannot remove yourself/);
    await assert.rejects(removeContact("admin", "outsider", uuid(13)), /Forbidden/);
    assert.equal((await rows("SELECT 1 FROM client_users")).length, 3);
  });
});

describe("a session after its membership changed", () => {
  const cookie = (extra: Partial<Session> = {}) =>
    ({
      expires: "",
      passwordVersion: liveSession.passwordVersion("hash"),
      user: {
        id: USERS.manager,
        orgId: ORG,
        orgSlug: "one",
        isOrgAdmin: false,
        isManager: true,
        isStaff: false,
        isClient: false,
      },
      ...extra,
    }) as Session;
  const member = {
    isOrgAdmin: false,
    isManager: true,
    isStaff: false,
    isClient: false,
    passwordHash: "hash",
  };

  it("uses the current roles and flags an outdated cookie", () => {
    const same = liveSession.applyLiveMembership(cookie(), member);
    assert.equal(same?.rolesChanged, false);
    assert.equal(same && "passwordVersion" in same, false);
    const demoted = liveSession.applyLiveMembership(cookie(), {
      ...member,
      isManager: false,
      isStaff: true,
    });
    assert.deepEqual(
      [demoted?.user.isManager, demoted?.user.isStaff, demoted?.rolesChanged],
      [false, true, true]
    );
  });

  it("is over when removed, left without roles, or the password changed", () => {
    const { applyLiveMembership } = liveSession;
    assert.equal(applyLiveMembership(cookie(), null), null);
    assert.equal(applyLiveMembership(cookie(), { ...member, isManager: false }), null);
    assert.equal(applyLiveMembership(cookie(), { ...member, passwordHash: "new" }), null);
    const old = cookie({ passwordVersion: undefined });
    assert.ok(applyLiveMembership(old, member), "cookies from before this check still work");
  });

  /** `requireSession` with a cookie that can (action) or can't (page) be written. */
  async function requireSession(session: Session | null, canWriteCookie: boolean) {
    const calls: string[] = [];
    const write = (name: string) => async () => {
      if (!canWriteCookie) throw new Error("Cookies are read-only here");
      calls.push(name);
    };
    const context = load("lib/org/context.ts", {
      "@/lib/auth": {
        auth: async () => session,
        signOut: write("signOut"),
        unstable_update: write("update"),
      },
      "@/lib/auth/live-session": liveSession,
      "@/lib/auth/redirect": { signedOutPath: () => "/login" },
      "@/lib/db": { db: null },
      "@/lib/db/schema": schema,
      "next/headers": { headers: async () => new Headers() },
      "next/navigation": {
        redirect: (to: string) => {
          throw new Error(`redirect ${to}`);
        },
      },
    });
    const outcome = await context
      .requireSession()
      .then(() => "allowed", (e: Error) => e.message);
    return [outcome, ...calls];
  }

  it("pages go through the refresh route, never straight to /login", async () => {
    const changed = { ...cookie(), rolesChanged: true };
    assert.deepEqual(await requireSession(null, false), ["redirect /api/auth/refresh"]);
    assert.deepEqual(await requireSession(changed, false), ["redirect /api/auth/refresh"]);
    assert.deepEqual(await requireSession(cookie(), false), ["allowed"]);
  });

  it("server actions fix the cookie themselves", async () => {
    const changed = { ...cookie(), rolesChanged: true };
    assert.deepEqual(await requireSession(null, true), ["redirect /login", "signOut"]);
    assert.deepEqual(await requireSession(changed, true), ["allowed", "update"]);
  });
});

describe("removal confirmation", () => {
  it("names the jobs and says what stays", () => {
    const text = memberRemovalMessage({
      name: "Dana",
      openJobs: ["A", "B", "C", "D", "E", "F"],
      isClient: false,
    });
    assert.match(text, /6 open jobs as crew or job lead: A, B, C, D, E and 1 more/);
    assert.match(
      memberRemovalMessage({ name: "Dana", openJobs: [], isClient: true }),
      /keep the client portal/
    );
  });
});
