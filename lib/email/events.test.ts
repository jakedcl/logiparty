/**
 * Runs the real server actions and mail code against in-memory Postgres with
 * the real migrations. Only sign-in, storage and the network are faked.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { after, before, beforeEach, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { ModuleKind, ScriptTarget, transpileModule } from "typescript";
import type { OrgActor } from "../db";
import * as schema from "../db/schema";

const nativeRequire = createRequire(import.meta.url);
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const ORG = id(1);
const OTHER_ORG = id(2);
const ACME = id(11);
const RIVAL = id(12);
const FOREIGN = id(13);
const JOB = id(21);
const JOB_NAME = "Expo <b>Hall</b>";

type Flags = Partial<
  Record<"isOrgAdmin" | "isManager" | "isStaff" | "isClient", boolean>
>;
/** Everyone in the test, by first name. Email is `{name}@example.com`. */
const people: Record<
  string,
  Flags & { n: number; org?: string; companies?: string[]; optedOut?: boolean }
> = {
  ada: { n: 101, isOrgAdmin: true, isManager: true },
  max: { n: 102, isManager: true, isStaff: true },
  quiet: { n: 103, isManager: true, optedOut: true },
  crew: { n: 104, isStaff: true },
  carl: { n: 105, isClient: true, companies: [ACME] },
  cleo: { n: 106, isClient: true, companies: [ACME] },
  rita: { n: 107, isClient: true, companies: [RIVAL] },
  hush: { n: 108, isClient: true, companies: [ACME], optedOut: true },
  olga: { n: 109, isManager: true, org: OTHER_ORG },
  omar: { n: 110, isClient: true, org: OTHER_ORG, companies: [FOREIGN] },
};

const pg = new PGlite({ extensions: { pg_trgm } });
const database = drizzle(pg, { schema });
type Database = typeof database;

let user: Record<string, unknown>;
let afterResponse: (() => Promise<void>)[] = [];
let mail: { to: string[]; subject: string; html: string; from: string }[] = [];
let mailFails = false;

function signIn(name: string, orgSlug = "bigrig") {
  const { n, org, isOrgAdmin, isManager, isStaff, isClient } = people[name];
  user = {
    id: id(n),
    email: `${name}@example.com`,
    name,
    orgId: org ?? ORG,
    orgSlug,
    orgName: "Big Rig Events",
    isOrgAdmin: Boolean(isOrgAdmin),
    isManager: Boolean(isManager),
    isStaff: Boolean(isStaff),
    isClient: Boolean(isClient),
  };
}

/** Same steps as lib/db: app role, then org settings, then the queries. */
async function withOrgQueries(
  orgId: string,
  build: (database: Database) => PromiseLike<unknown>[],
  actor?: OrgActor
) {
  return database.transaction(async (tx) => {
    await tx.execute(sql`SET LOCAL ROLE logiparty_app`);
    await tx.execute(sql`SELECT
      set_config('app.current_org_id', ${orgId}, true),
      set_config('app.is_client', ${actor?.isClient ? "true" : "false"}, true),
      set_config('app.client_company_id', ${actor?.clientCompanyId ?? ""}, true),
      set_config('app.current_user_id', ${actor?.userId ?? ""}, true)`);
    const results = [];
    for (const query of build(tx as unknown as Database)) results.push(await query);
    return results;
  });
}

const fakes: Record<string, unknown> = {
  "@/lib/db": {
    db: database,
    withOrgQueries,
    withOrgQuery: async (
      orgId: string,
      build: (database: Database) => PromiseLike<unknown>,
      actor?: OrgActor
    ) => (await withOrgQueries(orgId, (d) => [build(d)], actor))[0],
    clientOnlyActor: (u: { id: string; isClient: boolean }, companyId: string) =>
      u.isClient
        ? { isClient: true, clientCompanyId: companyId, userId: u.id }
        : undefined,
  },
  "@/lib/org/context": {
    requireSession: async () => ({ user }),
    getSessionClientCompany: async () => {
      const mine = Object.values(people).find((p) => id(p.n) === user.id);
      const companyId = mine?.companies?.[0];
      return companyId ? { id: companyId, name: "Acme <i>Co</i>" } : null;
    },
  },
  "@/lib/org/time-zone": { getOrgTimeZone: async () => "America/Los_Angeles" },
  "@/lib/storage/r2": {
    assertAllowedUpload: () => undefined,
    putJobObject: async () => ({ storageKey: "k", mimeType: "image/png", size: 1 }),
  },
  "@/lib/storage/direct-upload": {
    readFormFile: async (formData: FormData, field: string) =>
      formData.get(field),
  },
  "next/cache": { revalidatePath: () => undefined },
  "next/navigation": {
    redirect: () => {
      throw new Error("REDIRECT");
    },
  },
  "next/server": {
    after: (task: () => Promise<void>) => afterResponse.push(task),
  },
};

const loaded = new Map<string, Record<string, unknown>>();
/** Files that must see the fakes; everything else loads normally. */
const underTest = /^@\/lib\/(actions|email|activity|team|jobs)\//;

function load(name: string): Record<string, unknown> {
  if (Object.hasOwn(fakes, name)) return fakes[name] as Record<string, unknown>;
  if (!underTest.test(name) || name.includes("/templates/")) {
    return nativeRequire(
      name.startsWith("@/") ? path.join(process.cwd(), name.slice(2)) : name
    );
  }
  const cached = loaded.get(name);
  if (cached) return cached;
  const file = path.join(process.cwd(), `${name.slice(2)}.ts`);
  const { outputText } = transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { module: ModuleKind.CommonJS, target: ScriptTarget.ES2022 },
    fileName: file,
  });
  const mod = { exports: {} };
  loaded.set(name, mod.exports);
  new Function("require", "module", "exports", outputText)(load, mod, mod.exports);
  return mod.exports;
}

async function run(file: string, action: string, fields: Record<string, string | File>) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  const fn = load(`@/lib/actions/${file}`)[action] as (f: FormData) => Promise<unknown>;
  try {
    return (await fn(form)) as { error: string } | undefined;
  } catch (error) {
    if ((error as Error).message !== "REDIRECT") throw error;
  }
}

/** Finish the work queued for after the response. */
async function flush() {
  const tasks = afterResponse;
  afterResponse = [];
  for (const task of tasks) await task();
}

const uploadOnly = (name = "plan.pdf") =>
  run("documents", "uploadJobDocument", { jobId: JOB, file: new File(["x"], name) });
const upload = async (name?: string) => {
  await uploadOnly(name);
  await flush();
};
const sendNote = async (fields: Record<string, string> = { body: "Hello" }) => {
  await run("client-notes", "sendClientNote", fields);
  await flush();
};
const askTimeOff = async () => {
  await run("availability", "submitAvailabilityRequest", {
    startTime: "2027-01-04T09:00",
    endTime: "2027-01-05T17:00",
    timeZone: "America/New_York",
    reason: "Dentist & <u>rest</u>",
  });
  await flush();
};

const to = (...names: string[]) => names.map((n) => `${n}@example.com`).sort();
const recipients = () => mail.flatMap((m) => m.to).sort();

const realFetch = globalThis.fetch;
const realEnv = { ...process.env };

before(async () => {
  Object.assign(process.env, {
    RESEND_API_KEY: "test-key",
    EMAIL_FROM: "Logiparty <mail@example.com>",
  });
  globalThis.fetch = (async (_url: unknown, init: { body: string }) => {
    if (mailFails) throw new Error("mail is down");
    mail.push(JSON.parse(init.body));
    return new Response("{}");
  }) as unknown as typeof fetch;

  const dir = path.join(process.cwd(), "lib/db/migrations");
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    await pg.exec(readFileSync(path.join(dir, file), "utf8"));
  }
  await database.insert(schema.organizations).values([
    { id: ORG, slug: "bigrig", name: "Big Rig Events" },
    { id: OTHER_ORG, slug: "other", name: "Other" },
  ]);
  await database.insert(schema.clientCompanies).values([
    { id: ACME, orgId: ORG, name: "Acme" },
    { id: RIVAL, orgId: ORG, name: "Rival" },
    { id: FOREIGN, orgId: OTHER_ORG, name: "Foreign" },
  ]);
  for (const [name, p] of Object.entries(people)) {
    const orgId = p.org ?? ORG;
    await database
      .insert(schema.users)
      .values({ id: id(p.n), email: `${name}@example.com` });
    await database.insert(schema.orgMemberships).values({
      orgId,
      userId: id(p.n),
      isOrgAdmin: p.isOrgAdmin,
      isManager: p.isManager,
      isStaff: p.isStaff,
      isClient: p.isClient,
      notifyEmail: !p.optedOut,
    });
    for (const clientCompanyId of p.companies ?? []) {
      await database
        .insert(schema.clientUsers)
        .values({ orgId, clientCompanyId, userId: id(p.n) });
    }
  }
  await database.insert(schema.jobs).values({
    id: JOB,
    orgId: ORG,
    clientCompanyId: ACME,
    name: JOB_NAME,
    createdBy: id(people.ada.n),
  });
  await database.insert(schema.jobAssignments).values({
    orgId: ORG,
    jobId: JOB,
    userId: id(people.crew.n),
    phase: schema.ASSIGNMENT_PHASES[0],
    assignedRole: schema.ASSIGNMENT_ROLES[0],
  });
});

after(async () => {
  globalThis.fetch = realFetch;
  process.env = realEnv;
  await pg.close();
});

beforeEach(async () => {
  mail = [];
  afterResponse = [];
  mailFails = false;
  delete process.env.NEXT_PUBLIC_NORTHLINE_SANDBOX_HOST;
  delete process.env.NEXT_PUBLIC_NORTHLINE_PUBLIC_DEMO_HOST;
  await database.delete(schema.documents);
  await database.delete(schema.availabilityRequests);
});

test("a client note goes once to each manager who wants email", async () => {
  signIn("carl");
  await sendNote({ subject: "Dock\nhours", body: "<script>x</script> 7am?" });
  assert.deepEqual(recipients(), to("ada", "max"));
  const [{ html, subject, from }] = mail;
  assert.equal(from, "Big Rig Events <mail@example.com>");
  assert.doesNotMatch(subject, /\n/);
  assert.match(html, /Big Rig Events/);
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /<script>|<i>Co/);
  // The link's address is the tenant's subdomain; no other mention is allowed.
  assert.doesNotMatch(html.replace(/https:\/\/[^"]+/g, ""), /logiparty/i);
});

test("client and crew uploads go to managers", async () => {
  for (const name of ["carl", "crew"]) {
    mail = [];
    signIn(name);
    await upload();
    assert.deepEqual(recipients(), to("ada", "max"), name);
    assert.match(mail[0].html, new RegExp(`/dashboard/jobs/${JOB}`));
    assert.doesNotMatch(mail[0].html, /<b>Hall/);
  }
});

test("a manager's upload goes only to that client's contacts", async () => {
  signIn("max");
  await upload();
  assert.deepEqual(recipients(), to("carl", "cleo"));
  assert.match(mail[0].html, new RegExp(`/portal/jobs/${JOB}`));
});

test("another client or company can't upload, so nobody is emailed", async () => {
  for (const name of ["rita", "olga", "omar"]) {
    signIn(name);
    await assert.rejects(uploadOnly(), /Job not found|Forbidden/, name);
    assert.equal(afterResponse.length, 0);
  }
});

test("several files from one person send one email", async () => {
  signIn("carl");
  for (const name of ["a.pdf", "b.pdf", "c.pdf"]) await uploadOnly(name);
  await flush();
  assert.equal(mail.length, 1);
  assert.match(mail[0].html, /a\.pdf/);

  // Someone else's upload is separate news.
  signIn("cleo");
  await upload();
  assert.equal(mail.length, 2);

  // So is a file added after the window.
  await database.execute(
    sql`UPDATE documents SET created_at = now() - interval '11 minutes'`
  );
  await upload();
  assert.equal(mail.length, 3);
});

test("time off: managers hear about it, then the requester hears back", async () => {
  signIn("crew");
  await askTimeOff();
  assert.deepEqual(recipients(), to("ada", "max"));
  assert.match(mail[0].html, /Mon, Jan 4, 2027, 9:00 AM/);
  assert.match(mail[0].html, /&lt;u&gt;/);

  const [request] = await database.select().from(schema.availabilityRequests);
  // Typed in Los Angeles, so 9 AM is 17:00 UTC.
  assert.equal(request.startTime.toISOString(), "2027-01-04T17:00:00.000Z");
  mail = [];
  signIn("max");
  await run("availability", "reviewAvailabilityRequest", {
    id: request.id,
    status: "Denied",
  });
  await flush();
  assert.deepEqual(recipients(), to("crew"));
  assert.equal(mail[0].subject, "Time off denied");
});

test("a manager is never emailed about their own time off", async () => {
  signIn("max");
  await askTimeOff();
  assert.deepEqual(recipients(), to("ada"));

  mail = [];
  const [request] = await database.select().from(schema.availabilityRequests);
  await run("availability", "reviewAvailabilityRequest", {
    id: request.id,
    status: "Approved",
  });
  await flush();
  assert.deepEqual(mail, []);
});

test("a time-off request is answered once, and hidden once its person has left", async () => {
  signIn("crew");
  await askTimeOff();
  const [request] = await database.select().from(schema.availabilityRequests);
  signIn("max");
  const pending = () =>
    (
      load("@/lib/actions/availability").listPendingAvailabilityRequests as (
        orgId: string
      ) => Promise<unknown[]>
    )(ORG);
  assert.equal((await pending()).length, 1);

  const crewRow = sql`org_id = ${ORG} AND user_id = ${id(people.crew.n)}`;
  await database.execute(
    sql`UPDATE org_memberships SET is_staff = false, is_client = true WHERE ${crewRow}`
  );
  assert.equal((await pending()).length, 0);
  await database.execute(
    sql`UPDATE org_memberships SET is_staff = true, is_client = false WHERE ${crewRow}`
  );
  assert.equal((await pending()).length, 1);

  const answer = (status: string) =>
    run("availability", "reviewAvailabilityRequest", { id: request.id, status });
  await answer("Approved");
  await assert.rejects(answer("Denied"), /already reviewed/);
  const [saved] = await database.select().from(schema.availabilityRequests);
  assert.equal(saved.status, "Approved");
});

test("recipient lists stay inside the organization", async () => {
  const notify = load("@/lib/email/notify") as typeof import("./notify");
  assert.deepEqual(await notify.listManagerEmails(OTHER_ORG), to("olga"));
  assert.deepEqual(await notify.listClientUserEmails(ORG, FOREIGN), []);
  assert.deepEqual(await notify.listClientUserEmails(OTHER_ORG, ACME), []);
  assert.equal(await notify.getUserEmailIfNotified(ORG, id(people.olga.n)), null);
});

test("demo and sandbox copies send nothing", async () => {
  signIn("carl", "nlp-0123456789abcdef");
  await sendNote();
  signIn("carl");
  process.env.NEXT_PUBLIC_NORTHLINE_SANDBOX_HOST = "sandbox.example.com";
  await sendNote();
  delete process.env.NEXT_PUBLIC_NORTHLINE_SANDBOX_HOST;
  process.env.NEXT_PUBLIC_NORTHLINE_PUBLIC_DEMO_HOST = "try.example.com";
  await sendNote();
  assert.deepEqual(mail, []);
});

test("mail waits for the response, and a mail outage doesn't break the action", async (t) => {
  const logged = t.mock.method(console, "error", () => undefined);
  signIn("carl");
  mailFails = true;
  await uploadOnly();
  assert.equal((await database.select().from(schema.documents)).length, 1);
  assert.equal(afterResponse.length, 1);
  await flush();
  assert.equal(logged.mock.callCount(), 1);
});

const requestFields = {
  name: "Spring launch",
  jobStart: "2027-03-01T09:00",
  jobEnd: "2027-03-01T17:00",
  clientPocName: "Pat",
  clientPocPhone: "",
  notes: "Dock B",
};
const jobRow = async (jobId: string) =>
  (await database.select().from(schema.jobs)).find((j) => j.id === jobId)!;
/** Carl sends a request; returns it as the edit page would show it. */
async function sendRequest() {
  signIn("carl");
  const known = new Set((await database.select().from(schema.jobs)).map((j) => j.id));
  await run("portal-jobs", "requestJob", requestFields);
  const job = (await database.select().from(schema.jobs)).find((j) => !known.has(j.id))!;
  await new Promise((resolve) => setTimeout(resolve, 20));
  mail = [];
  return job;
}
const editRequest = (
  job: { id: string; updatedAt: Date },
  changes: Record<string, string>
) =>
  run("portal-jobs", "updateJobRequest", {
    ...requestFields,
    ...changes,
    id: job.id,
    openedAt: job.updatedAt.toISOString(),
  });
const editLogs = async (jobId: string) =>
  (await database.select().from(schema.activityLogs)).filter(
    (l) => l.jobId === jobId && l.action.startsWith("Edited")
  );

test("a colleague edits a draft request, and managers hear what changed", async () => {
  const job = await sendRequest();
  signIn("cleo");
  assert.equal(await editRequest(job, { jobEnd: "2027-03-01T20:00", notes: "" }), undefined);
  const saved = await jobRow(job.id);
  // Typed in Los Angeles, so 8 PM is 04:00 UTC the next day.
  assert.equal(saved.jobEnd?.toISOString(), "2027-03-02T04:00:00.000Z");
  assert.equal(saved.notes, null);
  assert.equal(saved.jobStart?.getTime(), job.jobStart?.getTime());
  assert.equal(saved.status, "draft");
  assert.equal((await editLogs(job.id)).length, 1);
  await flush();
  assert.deepEqual(recipients(), to("ada", "max"));
  assert.match(mail[0].html, /details, job end/);

  // Saving with nothing changed is quiet.
  mail = [];
  await editRequest(saved, { jobEnd: "2027-03-01T20:00", notes: "" });
  await flush();
  assert.deepEqual(mail, []);
  assert.equal((await editLogs(job.id)).length, 1);
});

test("a bad edit is refused and nothing is saved", async () => {
  const job = await sendRequest();
  assert.match((await editRequest(job, { name: " " }))!.error, /job name/);
  assert.match(
    (await editRequest(job, { jobEnd: "2027-03-01T08:00" }))!.error,
    /after job start/
  );
  assert.deepEqual(await jobRow(job.id), job);
});

test("an answered or since-changed request can't be edited", async () => {
  for (const change of [
    { status: "upcoming" as const },
    { status: "denied" as const },
    { updatedAt: new Date() },
  ]) {
    const job = await sendRequest();
    await database.update(schema.jobs).set(change).where(sql`id = ${job.id}`);
    assert.match((await editRequest(job, { name: "Late" }))!.error, /can’t be edited/);
    assert.equal((await jobRow(job.id)).name, "Spring launch");
    assert.equal((await editLogs(job.id)).length, 0);
    await flush();
    assert.deepEqual(mail, []);
  }
});

test("only the client company that sent a request can edit it", async () => {
  const job = await sendRequest();
  for (const name of ["rita", "omar"]) {
    signIn(name);
    await assert.rejects(editRequest(job, { name: "Mine" }), /Job not found/, name);
  }
  signIn("crew");
  await assert.rejects(editRequest(job, { name: "Mine" }), /Forbidden/);

  // Ada made this draft for Acme, so Acme can see it but not edit it.
  signIn("carl");
  const teamDraft = await jobRow(JOB);
  assert.match((await editRequest(teamDraft, { name: "Mine" }))!.error, /can’t be edited/);
  assert.equal((await jobRow(JOB)).name, JOB_NAME);
});

type PortalJobView = {
  notes: string | null;
  venueLogisticsNotes: string | null;
  clientOwnsNotes: boolean;
};
/** The job as Carl's portal page gets it. */
async function portalView(jobId: string): Promise<PortalJobView> {
  signIn("carl");
  const portal = load("@/lib/actions/portal-jobs") as {
    getPortalJob: (orgId: string, jobId: string) => Promise<PortalJobView>;
  };
  return portal.getPortalJob(ORG, jobId);
}
const staffEdit = (
  job: { id: string; name: string; clientCompanyId: string },
  notes: string
) => {
  signIn("max");
  return run("jobs", "updateJob", {
    id: job.id,
    name: job.name,
    clientCompanyId: job.clientCompanyId,
    status: "draft",
    notes,
  });
};

test("clients see their own request notes, never the team's", async () => {
  const job = await sendRequest();
  assert.equal((await portalView(job.id)).notes, "Dock B");

  // A staff edit that leaves the notes alone keeps them visible.
  await staffEdit(job, "Dock B");
  assert.equal((await portalView(job.id)).notes, "Dock B");

  const opened = await jobRow(job.id);
  await staffEdit(job, "Client pays late");
  await database
    .update(schema.jobs)
    .set({ venueLogisticsNotes: "Badge office is slow" })
    .where(sql`id = ${job.id}`);
  const view = await portalView(job.id);
  assert.equal(view.notes, null);
  assert.equal(view.venueLogisticsNotes, null);
  assert.equal(view.clientOwnsNotes, false);

  // A form opened before that edit is refused and cannot replace the note.
  assert.match((await editRequest(opened, {}))!.error, /can’t be edited/);
  assert.equal((await jobRow(job.id)).notes, "Client pays late");

  // Other fields can still be edited, with no notes box in the form.
  const withoutNotes: Partial<typeof requestFields> = { ...requestFields };
  delete withoutNotes.notes;
  const current = await jobRow(job.id);
  assert.equal(
    await run("portal-jobs", "updateJobRequest", {
      ...withoutNotes,
      name: "Spring launch 2",
      id: job.id,
      openedAt: current.updatedAt.toISOString(),
    }),
    undefined
  );
  const saved = await jobRow(job.id);
  assert.equal(saved.name, "Spring launch 2");
  assert.equal(saved.notes, "Client pays late");
});

test("notes on a job the team made stay internal", async () => {
  await database.update(schema.jobs).set({ notes: "Upsell" }).where(sql`id = ${JOB}`);
  assert.equal((await portalView(JOB)).notes, null);
});

test("staff edits logged before notes were tracked hide the notes", async () => {
  const job = await sendRequest();
  await database.insert(schema.activityLogs).values({
    orgId: ORG,
    userId: id(people.max.n),
    jobId: job.id,
    action: `Updated job "${job.name}"`,
    entityType: "job",
    entityId: job.id,
    metadata: { status: "draft" },
  });
  assert.equal((await portalView(job.id)).notes, null);
});
