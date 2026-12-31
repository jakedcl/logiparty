import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { installFakeNeon } from "@/lib/testing/fake-neon";

let fake: Awaited<ReturnType<typeof installFakeNeon>>;
let limits: typeof import("./rate-limit");

const rows = async () =>
  (
    await fake.pg.query<{ key: string; count: number }>(
      "SELECT key, count FROM rate_limits"
    )
  ).rows;
const allowedCount = (results: boolean[]) => results.filter(Boolean).length;
const times = <T>(n: number, fn: (i: number) => Promise<T>) =>
  Promise.all(Array.from({ length: n }, (_, i) => fn(i)));

before(async () => {
  fake = await installFakeNeon();
  limits = await import("./rate-limit");
});
beforeEach(() => fake.pg.exec("DELETE FROM rate_limits"));
after(() => fake.pg.close());

describe("rate limits in Postgres", () => {
  it("lets exactly 8 of 30 simultaneous logins through", async () => {
    const results = await times(30, () =>
      limits.loginAllowed("acme", "a@example.com", null)
    );
    assert.equal(allowedCount(results), 8);
    assert.equal((await rows())[0].count, 30);
  });

  it("keeps orgs and emails apart, ignoring case", async () => {
    await times(8, () => limits.loginAllowed("acme", "a@example.com", null));
    assert.equal(await limits.loginAllowed("ACME", "A@Example.com", null), false);
    assert.equal(await limits.loginAllowed("other", "a@example.com", null), true);
    assert.equal(await limits.loginAllowed("acme", "b@example.com", null), true);
  });

  it("starts over when the window ends, and blocked tries don't extend it", async () => {
    await times(8, () => limits.loginAllowed("acme", "a@example.com", null));
    const expiry = () =>
      fake.pg.query("SELECT expires_at::text FROM rate_limits");
    const first = await expiry();
    assert.equal(await limits.loginAllowed("acme", "a@example.com", null), false);
    assert.deepEqual((await expiry()).rows, first.rows);

    await fake.pg.exec("UPDATE rate_limits SET expires_at = now() - interval '1 second'");
    const results = await times(30, () =>
      limits.loginAllowed("acme", "a@example.com", null)
    );
    assert.equal(allowedCount(results), 8);
  });

  it("removes expired rows as new windows start", async () => {
    await fake.pg.exec(`
      INSERT INTO rate_limits SELECT 'old' || n, 1, now() - interval '1 minute'
      FROM generate_series(1, 10) n;
      INSERT INTO rate_limits VALUES ('live', 1, now() + interval '1 minute');
    `);
    await limits.passwordResetAllowed("acme", "a@example.com");
    const keys = (await rows()).map((r) => r.key);
    assert.equal(keys.length, 2);
    assert.ok(keys.includes("live"));
  });

  it("clears the account on success", async () => {
    await times(8, () => limits.loginAllowed("acme", "a@example.com", null));
    await limits.recordLoginSuccess("acme", "a@example.com", null);
    assert.equal(await limits.loginAllowed("acme", "a@example.com", null), true);
  });

  it("stops one IP guessing across many accounts, without using up their tries", async () => {
    const ip = "203.0.113.7";
    const results = await times(120, (i) =>
      limits.loginAllowed("acme", `user${i}@example.com`, ip)
    );
    assert.equal(allowedCount(results), 100);
    // 100 accounts + 1 IP: the 20 blocked tries never reached an account.
    assert.equal((await rows()).length, 101);
    assert.equal(
      await limits.loginAllowed("acme", "a@example.com", "203.0.113.8"),
      true
    );
  });

  it("doesn't count successful logins against a shared IP", async () => {
    const ip = "203.0.113.7";
    for (let i = 0; i < 150; i++) {
      const email = `crew${i}@example.com`;
      assert.equal(await limits.loginAllowed("acme", email, ip), true);
      await limits.recordLoginSuccess("acme", email, ip);
    }
  });

  it("doesn't let one good login wipe an IP's failed tries", async () => {
    const ip = "203.0.113.7";
    await times(100, (i) =>
      limits.loginAllowed("acme", `user${i}@example.com`, ip)
    );
    await limits.recordLoginSuccess("acme", "user0@example.com", ip);
    assert.equal(await limits.loginAllowed("acme", "x@example.com", ip), true);
    assert.equal(await limits.loginAllowed("acme", "y@example.com", ip), false);
  });

  it("allows 5 password resets, separate from login tries", async () => {
    const results = await times(9, () =>
      limits.passwordResetAllowed("acme", "a@example.com")
    );
    assert.equal(allowedCount(results), 5);
    assert.equal(await limits.loginAllowed("acme", "a@example.com", null), true);
  });

  it("limits password resets per IP, without using up blocked accounts", async () => {
    const results = await times(25, (i) =>
      limits.passwordResetAllowed("acme", `user${i}@example.com`, "203.0.113.7")
    );
    assert.equal(allowedCount(results), 20);
    assert.equal((await rows()).length, 21);
    assert.equal(
      await limits.passwordResetAllowed("acme", "a@example.com", "203.0.113.8"),
      true
    );
  });

  it("limits leads per IP as well as per email", async () => {
    const perIp = await times(14, (i) =>
      limits.leadAllowed(`lead${i}@example.com`, "203.0.113.7")
    );
    assert.equal(allowedCount(perIp), 10);
    const perEmail = await times(5, () =>
      limits.leadAllowed("one@example.com", null)
    );
    assert.equal(allowedCount(perEmail), 3);
  });

  it("stores no raw email or IP", async () => {
    await limits.loginAllowed("acme", "a@example.com", "203.0.113.7");
    for (const { key } of await rows()) assert.match(key, /^[0-9a-f]{64}$/);
  });

  it("is closed to the tenant role", async () => {
    await fake.pg.exec("SET ROLE logiparty_app");
    try {
      await assert.rejects(
        fake.pg.query("SELECT * FROM rate_limits"),
        /permission denied/
      );
    } finally {
      await fake.pg.exec("RESET ROLE");
    }
  });
});

// Last: it removes the table.
describe("before the migration has run", () => {
  it("still allows sign-in, and still limits it", async () => {
    await fake.pg.exec("DROP TABLE rate_limits");
    const results = await times(12, () =>
      limits.loginAllowed("acme", "gap@example.com", "203.0.113.7")
    );
    assert.equal(allowedCount(results), 8);
    await limits.recordLoginSuccess("acme", "gap@example.com", "203.0.113.7");
    assert.equal(await limits.loginAllowed("acme", "gap@example.com", null), true);
  });
});
