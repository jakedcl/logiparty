import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { inspect } from "node:util";
import { sql } from "drizzle-orm";
import { installFakeNeon } from "@/lib/testing/fake-neon";

let fake: Awaited<ReturnType<typeof installFakeNeon>>;
let db: NonNullable<typeof import("./index").db>;
let withOrgQuery: typeof import("./index").withOrgQuery;
let schema: typeof import("./schema");
const ORG = "11111111-1111-4111-8111-111111111111";

before(async () => {
  fake = await installFakeNeon();
  const loaded = await import("./index");
  db = loaded.db!;
  ({ withOrgQuery, schema } = loaded);
});
after(() => fake.pg.close());

/** What Next.js would print to the logs. */
async function printed(run: () => PromiseLike<unknown>) {
  try {
    await run();
  } catch (error) {
    return { error: error as Error, text: inspect(error, { depth: 9 }) };
  }
  throw new Error("expected the query to fail");
}
const jane = { email: "jane@example.com", firstName: "Jane\nQ", lastName: "Doe" };

it("keeps the query, code and constraint, not the values", async () => {
  await db.insert(schema.users).values(jane);
  const { error, text } = await printed(() => db.insert(schema.users).values(jane));
  assert.doesNotMatch(text, /jane|Doe/i);
  assert.match(text, /insert into "users"/);
  assert.match(text, /23505/);
  assert.match(text, /duplicate key value/);
  assert.match(error.stack ?? "", /private-errors\.test/, "still says where");
});

it("covers selects, raw SQL, relational queries and batches", async () => {
  const id = "Jane Doe";
  const byId = sql`id = ${id}::uuid`;
  for (const run of [
    () => db.select().from(schema.users).where(byId),
    () => db.execute(sql`SELECT ${id}::uuid`),
    () => db.execute(sql`SELECT ${id}::timestamptz`),
    () => db.query.users.findFirst({ where: byId }),
    () => db.batch([db.insert(schema.users).values(jane)]),
    () => withOrgQuery(ORG, (d) => d.execute(sql`SELECT ${id}::uuid`)),
  ]) {
    const { text } = await printed(run);
    assert.doesNotMatch(text, /jane|Doe/i, String(run));
    assert.match(text, /22P02|22007|23505/, String(run));
  }
});
