import assert from "node:assert/strict";
import { it } from "node:test";
import { seedNorthlineCommercial, seedNorthlineRich } from "./seed-northline";
import { toDateTimeLocalValue } from "../time/zone";

function jobScheduleDates(statement: { values: unknown[] }): string[] {
  return statement.values
    .filter((value) => value instanceof Date)
    .slice(0, 6)
    .map((value) => toDateTimeLocalValue(value as Date));
}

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
  assert.deepEqual(jobScheduleDates(festival), [
    "2026-11-14T10:00",
    "2026-11-15T22:00",
    "2026-11-13T07:00",
    "2026-11-14T11:00",
    "2026-11-15T18:00",
    "2026-11-16T22:00",
  ]);

  const quote = statements.find(
    (statement) =>
      statement.sql.includes("INSERT INTO quotes") &&
      statement.sql.includes("NL-Q-2401")
  );
  assert.deepEqual(quote?.values.slice(0, 2), [
    new Date("2026-11-06T14:00:00.000Z"),
    new Date("2026-11-20T14:00:00.000Z"),
  ]);

  const invoice = statements.find(
    (statement) =>
      statement.sql.includes("INSERT INTO invoices") &&
      statement.sql.includes("NL-INV-2401")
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

  const quote = statements.find(
    (statement) =>
      statement.sql.includes("INSERT INTO quotes") &&
      statement.sql.includes("NL-Q-2401")
  );
  assert.deepEqual(quote?.values.slice(0, 2), [
    new Date("2026-03-02T02:30:00.123Z"),
    new Date("2026-03-16T01:30:00.123Z"),
  ]);
  const invoice = statements.find(
    (statement) =>
      statement.sql.includes("INSERT INTO invoices") &&
      statement.sql.includes("NL-INV-2401")
  );
  assert.equal(invoice?.values[0], "2026-04-01");
});

it("anchors Northline quote created_at and updated_at to the fixture reference", async () => {
  const reference = new Date("2026-11-09T14:00:00.000Z");
  const statements: { sql: string; values: unknown[] }[] = [];
  const sql = async (parts: TemplateStringsArray, ...values: unknown[]) => {
    statements.push({ sql: parts.join("?"), values });
  };

  await seedNorthlineCommercial(sql, reference);

  const anchor2401 = statements.find(
    (statement) =>
      statement.sql.includes("SET created_at") &&
      statement.sql.includes("NL-Q-2401")
  );
  assert.ok(anchor2401);
  const [createdAt, updatedAt] = anchor2401.values as Date[];
  assert.equal(createdAt.toISOString(), "2026-11-04T14:00:00.000Z");
  assert.equal(updatedAt.toISOString(), "2026-11-07T14:00:00.000Z");
});

it("seeds locations, receipts, requirements, returns, and billing showcase rows", async () => {
  const reference = new Date("2026-11-09T14:00:00.000Z");
  const statements: { sql: string; values: unknown[] }[] = [];
  const sql = async (parts: TemplateStringsArray, ...values: unknown[]) => {
    statements.push({ sql: parts.join("?"), values });
  };

  await seedNorthlineRich(sql, "fixture-password-hash", reference);
  await seedNorthlineCommercial(sql, reference);

  const sqlText = statements.map((s) => s.sql).join("\n");
  assert.match(sqlText, /warehouse_location/);
  assert.match(sqlText, /photo_storage_key/);
  assert.match(sqlText, /client_inventory_receipt_photos/);
  assert.match(sqlText, /client_inventory_receipts/);
  assert.match(sqlText, /coi_required/);
  assert.match(sqlText, /quantity_missing/);
  assert.match(sqlText, /actual_hours/);
  assert.match(sqlText, /activity_logs/);
  assert.match(sqlText, /client_company_storage_rates/);
  assert.match(sqlText, /storage_billing_runs/);
  assert.match(sqlText, /Handling — October 2026/);

  const showroom = statements.find(
    (statement) =>
      statement.sql.includes("INSERT INTO jobs") &&
      statement.values.includes("Showroom Load-In")
  );
  assert.ok(showroom);
  assert.deepEqual(jobScheduleDates(showroom), [
    "2026-11-09T10:00",
    "2026-11-10T22:00",
    "2026-11-08T07:00",
    "2026-11-09T11:00",
    "2026-11-09T18:00",
    "2026-11-10T22:00",
  ]);
});