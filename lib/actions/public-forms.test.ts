/** Marketing lead form and password reset request, against a fake Neon + Resend. */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, beforeEach, describe, it } from "node:test";
import { installFakeNeon } from "@/lib/testing/fake-neon";

let fake: Awaited<ReturnType<typeof installFakeNeon>>;
let submitMarketingLead: typeof import("./leads").submitMarketingLead;
let requestPasswordReset: typeof import("./password-reset").requestPasswordReset;

const env = process.env as Record<string, string | undefined>;
const lead = (extra = {}) => ({
  submissionId: randomUUID(),
  name: "Sam Rivera",
  email: "Sam@example.com",
  message: "Two warehouses",
  ...extra,
});
const savedLeads = async () =>
  (await fake.pg.query<{ message: string }>("SELECT * FROM marketing_leads")).rows;

before(async () => {
  // Before React loads: missing email keys only count as a failure in production.
  env.NODE_ENV = "production";
  fake = await installFakeNeon();
  ({ submitMarketingLead } = await import("./leads"));
  ({ requestPasswordReset } = await import("./password-reset"));
});
beforeEach(async () => {
  await fake.pg.exec("DELETE FROM rate_limits; DELETE FROM marketing_leads;");
  fake.emails.length = 0;
  fake.resend.status = 200;
  env.RESEND_API_KEY = "re_test";
  env.LEADS_NOTIFY_EMAIL = "owner@example.com";
});
after(() => fake.pg.close());

describe("submitMarketingLead", () => {
  it("saves the lead and notifies", async () => {
    assert.deepEqual(await submitMarketingLead(lead()), { ok: true });
    assert.equal((await savedLeads()).length, 1);
    assert.equal(fake.emails.length, 1);
  });

  it("says not delivered when the honeypot is filled, and does nothing", async () => {
    const result = await submitMarketingLead(lead({ referralCode: "x" }));
    assert.equal(result.ok, false);
    assert.match(result.ok ? "" : result.error, /not delivered/);
    assert.equal((await savedLeads()).length, 0);
    assert.equal(fake.emails.length, 0);
  });

  it("reports a failed email, keeps the row, and doesn't duplicate it on retry", async () => {
    const input = lead();
    fake.resend.status = 500;
    const failed = await submitMarketingLead(input);
    assert.equal(failed.ok, false);
    assert.match(failed.ok ? "" : failed.error, /hello@logiparty\.com/);
    assert.equal((await savedLeads()).length, 1);

    fake.resend.status = 200;
    const retry = { ...input, message: "Three warehouses" };
    assert.deepEqual(await submitMarketingLead(retry), { ok: true });
    const saved = await savedLeads();
    assert.equal(saved.length, 1);
    assert.equal(saved[0].message, "Three warehouses");
  });

  for (const name of ["RESEND_API_KEY", "LEADS_NOTIFY_EMAIL"]) {
    it(`reports an error in production when ${name} is missing`, async () => {
      delete env[name];
      const result = await submitMarketingLead(lead());
      assert.equal(result.ok, false);
      assert.equal((await savedLeads()).length, 1);
    });
  }

  it("saves a double submit once, with one email key for Resend to drop repeats", async () => {
    const input = lead();
    await Promise.all([submitMarketingLead(input), submitMarketingLead(input)]);
    assert.equal((await savedLeads()).length, 1);
    assert.equal(new Set(fake.emails.map((e) => e.idempotencyKey)).size, 1);
    assert.ok((fake.emails[0].idempotencyKey ?? "").length <= 256);
  });

  it("stops the fourth request in an hour from one email", async () => {
    for (let i = 0; i < 3; i++) {
      assert.equal((await submitMarketingLead(lead())).ok, true);
    }
    const blocked = await submitMarketingLead(lead());
    assert.match(blocked.ok ? "" : blocked.error, /hello@logiparty\.com/);
    assert.equal((await savedLeads()).length, 3);
  });
});

describe("requestPasswordReset", () => {
  it("answers the same when sent, limited, unknown, or the email fails", async () => {
    await fake.pg.exec(`
      INSERT INTO organizations (id, name, slug)
        VALUES ('11111111-1111-4111-8111-111111111111', 'Acme', 'acme');
      INSERT INTO users (id, email, password_hash)
        VALUES ('22222222-2222-4222-8222-222222222222', 'a@example.com', 'x');
      INSERT INTO org_memberships (org_id, user_id)
        VALUES ('11111111-1111-4111-8111-111111111111',
                '22222222-2222-4222-8222-222222222222');
    `);
    const answers = [await requestPasswordReset("acme", "nobody@example.com")];
    assert.equal(fake.emails.length, 0);

    fake.resend.status = 500;
    answers.push(await requestPasswordReset("acme", "a@example.com"));
    fake.resend.status = 200;
    for (let i = 0; i < 6; i++) {
      answers.push(await requestPasswordReset("acme", "a@example.com"));
    }
    assert.equal(fake.emails.length, 5);
    for (const answer of answers) assert.deepEqual(answer, answers[0]);
  });
});
