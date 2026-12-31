import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import type { db } from "@/lib/db";
import { dateKeyIn } from "@/lib/time/zone";
import { overdueUpdate } from "./overdue";

const NY = "America/New_York";

const org = "00000000-0000-4000-8000-000000000001";
const otherOrg = "00000000-0000-4000-8000-000000000002";

describe("overdueUpdate", () => {
  it("marks only late invoices with a balance, once", async () => {
    const client = new PGlite();
    await client.exec(`
      CREATE TYPE invoice_status AS ENUM
        ('draft', 'sent', 'partially_paid', 'paid', 'void', 'overdue');
      CREATE TABLE invoices (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        org_id uuid NOT NULL,
        invoice_number text NOT NULL,
        status invoice_status NOT NULL,
        due_date date NOT NULL,
        total_cents integer NOT NULL DEFAULT 1000,
        amount_paid_cents integer NOT NULL DEFAULT 0,
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      INSERT INTO invoices (org_id, invoice_number, status, due_date, amount_paid_cents) VALUES
        ('${org}', 'sent-late', 'sent', '2026-12-09', 0),
        ('${org}', 'part-late', 'partially_paid', '2026-12-09', 400),
        ('${org}', 'due-today', 'sent', '2026-12-10', 0),
        ('${org}', 'due-later', 'sent', '2026-12-11', 0),
        ('${org}', 'no-balance', 'sent', '2026-12-09', 1000),
        ('${org}', 'draft', 'draft', '2026-12-09', 0),
        ('${org}', 'void', 'void', '2026-12-09', 0),
        ('${org}', 'paid', 'paid', '2026-12-09', 1000),
        ('${otherOrg}', 'other-org', 'sent', '2026-12-09', 0);
    `);
    const database = drizzle(client) as unknown as NonNullable<typeof db>;

    // 11 PM on Dec 10 in New York is already Dec 11 in UTC.
    const today = dateKeyIn(new Date("2026-12-11T04:00:00Z"), NY);
    assert.equal(today, "2026-12-10");
    assert.equal((await overdueUpdate(database, org, today)).length, 2);
    assert.equal((await overdueUpdate(database, org, today)).length, 0);

    const { rows } = await client.query<{ invoice_number: string }>(
      "SELECT invoice_number FROM invoices WHERE status = 'overdue' ORDER BY 1"
    );
    assert.deepEqual(rows.map((r) => r.invoice_number), ["part-late", "sent-late"]);

    // An hour later it is Dec 11 in New York and the next one is late.
    const tomorrow = dateKeyIn(new Date("2026-12-11T05:00:00Z"), NY);
    assert.equal((await overdueUpdate(database, org, tomorrow)).length, 1);
    await client.close();
  });
});
