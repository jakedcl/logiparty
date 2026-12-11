import assert from "node:assert/strict";
import { it } from "node:test";
import { seedNorthlineCommercial, seedNorthlineRich } from "./seed-northline";
import { toDateTimeLocalValue } from "../time/zone";

it("anchors Northline job and commercial dates to one supplied fixture date", async () => {
  const reference = new Date("2026-11-09T14:00:00.000Z");
  const statements: { sql: string; values: unknown[] }[] = [];
  const sql = async (parts: TemplateStringsArray, ...values: unknown[]) => {
    statements.push({ sql: parts.join("?"), values });
  };

  await seedNorthlineRich(sql, "fixture-password-hash", reference);
  await seedNorthlineCommercial(sql, reference);

  const festival = statements.find(
    (statement) =>
      statement.sql.includes("INSERT INTO jobs") &&
      statement.values.includes("Waterfront Festival")
  );
  assert.ok(festival);
  assert.deepEqual(
    festival.values.filter((value) => value instanceof Date).map((value) => toDateTimeLocalValue(value)),
    [
      "2026-11-14T10:00",
      "2026-11-15T22:00",
      "2026-11-13T07:00",
      "2026-11-14T11:00",
      "2026-11-15T18:00",
      "2026-11-16T22:00",
    ]
  );

  const quote = statements.find((statement) =>
    statement.sql.includes("INSERT INTO quotes")
  );
  assert.deepEqual(quote?.values.slice(0, 2), [
    new Date("2026-11-06T14:00:00.000Z"),
    new Date("2026-11-20T14:00:00.000Z"),
  ]);

  const invoice = statements.find((statement) =>
    statement.sql.includes("INSERT INTO invoices")
  );
  assert.deepEqual(invoice?.values.slice(0, 2), [
    "2026-12-07",
    new Date("2026-11-08T14:00:00.000Z"),
  ]);
  assert.equal(reference.toISOString(), "2026-11-09T14:00:00.000Z");
});

it("uses the New York calendar across midnight UTC and daylight saving", async () => {
  const reference = new Date("2026-03-05T02:30:00.123Z");
  const statements: { sql: string; values: unknown[] }[] = [];
  const sql = async (parts: TemplateStringsArray, ...values: unknown[]) => {
    statements.push({ sql: parts.join("?"), values });
  };

  await seedNorthlineRich(sql, "fixture-password-hash", reference);
  await seedNorthlineCommercial(sql, reference);

  const festival = statements.find(
    (statement) =>
      statement.sql.includes("INSERT INTO jobs") &&
      statement.values.includes("Waterfront Festival")
  );
  const jobTimes = festival?.values.filter((value) => value instanceof Date);
  assert.equal(jobTimes?.[0]?.toISOString(), "2026-03-09T14:00:00.000Z");
  assert.equal(jobTimes?.[2]?.toISOString(), "2026-03-08T11:00:00.000Z");

  const quote = statements.find((statement) =>
    statement.sql.includes("INSERT INTO quotes")
  );
  assert.deepEqual(quote?.values.slice(0, 2), [
    new Date("2026-03-02T02:30:00.123Z"),
    new Date("2026-03-16T01:30:00.123Z"),
  ]);
  const invoice = statements.find((statement) =>
    statement.sql.includes("INSERT INTO invoices")
  );
  assert.equal(invoice?.values[0], "2026-04-01");
});
