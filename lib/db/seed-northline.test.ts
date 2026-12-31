import assert from "node:assert/strict";
import { it } from "node:test";
import { seedNorthlineCommercial, seedNorthlineRich } from "./seed-northline";
import { toDateTimeLocalValue } from "../time/zone";

const NY = "America/New_York";

function jobScheduleDates(statement: { values: unknown[] }): string[] {
  return statement.values
    .filter((value) => value instanceof Date)
    .slice(0, 6)
    .map((value) => toDateTimeLocalValue(value as Date, NY));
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
  assert.deepEqual(invoice?.values.slice(0, 3), [
    "2026-11-08",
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
  assert.equal(invoice?.values[0], "2026-03-03");
  assert.equal(invoice?.values[1], "2026-04-01");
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
  const seedText = statements
    .map((s) => `${s.sql}\n${s.values.map(String).join(" ")}`)
    .join("\n");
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
  assert.match(seedText, /Handling — October 2026/);

  const dumbo = statements.find(
    (statement) =>
      statement.sql.includes("INSERT INTO jobs") &&
      statement.values.includes("DUMBO Street Fair")
  );
  assert.ok(dumbo);
  const dumboTimes = jobScheduleDates(dumbo);
  assert.equal(dumboTimes[4], "2026-11-08T18:00");
  assert.ok(
    dumboTimes[5]! >= dumboTimes[4]!,
    `DUMBO load-out end ${dumboTimes[5]} is before start ${dumboTimes[4]}`
  );

  const walkthroughLoadOut = statements.find(
    (statement) =>
      statement.sql.includes("SET load_out_end") &&
      statement.sql.includes("DUMBO Street Fair")
  );
  assert.ok(walkthroughLoadOut);
  const walkthroughEnd = walkthroughLoadOut.values.find(
    (value) => value instanceof Date
  ) as Date;
  assert.equal(toDateTimeLocalValue(walkthroughEnd, NY), "2026-11-08T22:00");
  assert.ok(
    toDateTimeLocalValue(walkthroughEnd, NY) >= dumboTimes[4]!,
    "DUMBO walkthrough load-out end is before load-out start"
  );
});

it("keeps every Northline job window end on or after its start", async () => {
  const reference = new Date("2026-11-09T14:00:00.000Z");
  const statements: { sql: string; values: unknown[] }[] = [];
  const sql = async (parts: TemplateStringsArray, ...values: unknown[]) => {
    statements.push({ sql: parts.join("?"), values });
  };

  await seedNorthlineRich(sql, "fixture-password-hash", reference);
  await seedNorthlineCommercial(sql, reference);

  const jobs = statements.filter((statement) =>
    statement.sql.includes("INSERT INTO jobs")
  );
  assert.ok(jobs.length > 0);
  for (const job of jobs) {
    const times = jobScheduleDates(job);
    assert.equal(times.length, 6, String(job.values.find((v) => typeof v === "string")));
    const [jobStart, jobEnd, liStart, liEnd, loStart, loEnd] = times;
    const name = job.values.find(
      (value) => typeof value === "string" && !String(value).includes("job_status")
    );
    assert.ok(jobEnd! >= jobStart!, `${name} job window`);
    assert.ok(liEnd! >= liStart!, `${name} load-in window`);
    assert.ok(loEnd! >= loStart!, `${name} load-out window`);
  }

  const dated = statements.flatMap((statement) =>
    statement.values.filter((value): value is Date => value instanceof Date)
  );
  for (const date of dated) {
    const year = date.getUTCFullYear();
    assert.ok(year === 2026, `seed date ${date.toISOString()} is not in 2026`);
    const month = date.getUTCMonth();
    assert.ok(
      month >= 8 && month <= 11,
      `seed date ${date.toISOString()} is outside Sep–Dec 2026`
    );
  }

  const issueDates = statements.flatMap((statement) =>
    statement.sql.includes("INSERT INTO invoices") ||
    statement.sql.includes("SET issue_date")
      ? statement.values.filter(
          (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
        )
      : []
  );
  assert.ok(issueDates.includes("2026-11-08"));
  assert.equal(
    issueDates.some((value) => String(value).startsWith("2026-12-30")),
    false
  );

  const timeOff = statements.filter((statement) =>
    statement.sql.includes("INSERT INTO availability_requests")
  );
  assert.ok(timeOff.length >= 3);
  for (const row of timeOff) {
    assert.ok(
      row.sql.includes("created_at"),
      "time-off seed must set created_at from the fixture clock"
    );
    const created = row.values.filter((value) => value instanceof Date).at(-1) as
      | Date
      | undefined;
    assert.ok(created);
    assert.equal(created.toISOString().startsWith("2026-11-08"), true);
  }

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