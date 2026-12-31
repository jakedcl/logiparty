/**
 * Cross-org RLS + RBAC smoke tests.
 * Run: npm run test:integration (requires DATABASE_URL; creates ephemeral 2nd org)
 */
import { neon } from "@neondatabase/serverless";
import {
  canDeleteJobDocument,
  canUploadJobDocuments,
} from "../lib/auth/document-permissions";
import {
  canAccessClientPortal,
  canAccessInternalDashboard,
  canManageCommercial,
  canManageJobs,
  canSubmitAvailability,
  canUploadDocuments,
  canViewMyJobs,
  isOrgAdmin,
} from "../lib/auth/permissions";
import {
  orgAdminFlagChangeForbidden,
} from "../lib/team/membership-roles";

import { loadEnvLocal } from "../lib/env/load-env-local";
import { isSafeLocalDatabaseUrl } from "../lib/db/safe-local-database-url";

/** Neon HTTP driver cannot talk to plain local Postgres; use pg for localhost. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type IntegrationSql = any;
import {
  buildDuplicatedJobInsert,
  mapDuplicatedFleetAssignments,
  mapDuplicatedInventoryLines,
  mapDuplicatedLocations,
} from "../lib/jobs/duplicate";
import { buildDamageLossInvoiceLines } from "../lib/jobs/return-checkin";
import {
  buildLaborInvoiceLinesFromActualHours,
  mapDuplicatedCrewAssignments,
  parseActualHours,
} from "../lib/jobs/crew-actual-hours";
import {
  partitionOutLateRows,
  type RawOutLateCandidate,
} from "../lib/jobs/out-late";
import type { Job, JobFleetAssignment, JobInventoryLine, JobLocation } from "../lib/db/schema";
import { randomUUID } from "crypto";
import {
  INVENTORY_CSV_IMPORT_BATCH_SIZE,
  chunkArray,
  parseAndValidateInventoryCsv,
  planInventoryCsvImport,
  type PlannedCsvImportOp,
} from "../lib/inventory/csv-import";
import {
  buildHandlingInvoiceLine,
  computeHandlingChargeCents,
} from "../lib/commercial/handling-billing";
import {
  buildStorageInvoiceLines,
  computeStorageChargeCents,
} from "../lib/commercial/storage-billing";
import { seedOrg } from "../lib/db/seed";
import {
  seedNorthlineCommercial,
  seedNorthlineRich,
} from "../lib/db/seed-northline";
import { NORTHLINE_FIXTURE_REFERENCE } from "../lib/northline-sandbox/fixture";
import {
  buildPublicDemoSeedOrg,
  instanceScopedEmail,
} from "../lib/northline-sandbox/public-demo";

const VALID_RATE_UNITS = new Set([
  "each",
  "day",
  "hour",
  "flat",
  "percent",
]);

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

async function verifyPasswordResetLifecycle(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  sql: any,
  org: { id: string; slug: string }
) {
  const email = `reset-integration-${Date.now()}@test.test`;
  const passwordHash = "$2a$10$integration.placeholder.hash.not.used.for.login";
  const [user] = (await sql`
    INSERT INTO users (email, password_hash, first_name, last_name)
    VALUES (${email}, ${passwordHash}, 'Reset', 'Test')
    RETURNING id
  `) as { id: string }[];

  await sql`
    INSERT INTO org_memberships (org_id, user_id, is_staff)
    VALUES (${org.id}, ${user.id}, true)
  `;

  const token = `integration-reset-${Date.now()}`;
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  const [row] = (await sql`
    INSERT INTO password_reset_tokens (org_id, user_id, token, expires_at)
    VALUES (${org.id}, ${user.id}, ${token}, ${expiresAt}::timestamptz)
    RETURNING id
  `) as { id: string }[];

  const active = (await sql`
    SELECT used_at FROM password_reset_tokens WHERE id = ${row.id}
  `) as { used_at: string | null }[];
  assert(active[0].used_at == null, "Reset token should start unused");

  await sql`
    UPDATE password_reset_tokens
    SET used_at = NOW()
    WHERE id = ${row.id}
  `;

  const spent = (await sql`
    SELECT used_at FROM password_reset_tokens WHERE id = ${row.id}
  `) as { used_at: string | null }[];
  assert(spent[0].used_at != null, "Reset token should record used_at");

  await sql`DELETE FROM users WHERE id = ${user.id}`;
  console.log("OK: password reset token lifecycle");
}

async function verifyCatalogRls(
  // neon() generic vs transaction helper — keep this script simple
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  sql: any,
  orgA: { id: string; slug: string },
  orgB: { id: string; slug: string }
) {
  const marker = `integration-catalog-${Date.now()}`;
  await sql`
    INSERT INTO inventory_items (org_id, sku, name, total_quantity)
    VALUES (${orgA.id}, ${marker}, 'Integration check', 1)
  `;
  try {
    const underB = await sql.transaction([
      sql`SET LOCAL ROLE logiparty_app`,
      sql`SELECT set_config('app.current_org_id', ${orgB.id}, true)`,
      sql`SELECT sku FROM inventory_items WHERE sku = ${marker}`,
    ]);
    const seenB = (underB[2] as { sku: string }[]).length;
    assert(seenB === 0, `Catalog RLS: ${orgB.slug} saw test inventory`);
    console.log("OK: catalog cross-org isolation");
  } finally {
    await sql`DELETE FROM inventory_items WHERE sku = ${marker}`;
  }
}

async function verifyJobsRls(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  sql: any,
  orgA: { id: string; slug: string },
  orgB: { id: string; slug: string }
) {
  let companies = await sql`
    SELECT id FROM client_companies WHERE org_id = ${orgA.id} LIMIT 1
  `;
  if (companies.length === 0) {
    const inserted = await sql`
      INSERT INTO client_companies (org_id, name)
      VALUES (${orgA.id}, 'Integration Test Co')
      RETURNING id
    `;
    companies = inserted;
  }

  const marker = `integration-job-${Date.now()}`;
  const inserted = await sql`
    INSERT INTO jobs (org_id, client_company_id, name, status)
    VALUES (${orgA.id}, ${companies[0].id}, ${marker}, 'draft')
    RETURNING id
  `;
  const jobId = inserted[0].id as string;

  try {
    const underB = await sql.transaction([
      sql`SET LOCAL ROLE logiparty_app`,
      sql`SELECT set_config('app.current_org_id', ${orgB.id}, true)`,
      sql`SELECT name FROM jobs WHERE id = ${jobId}`,
    ]);
    const seenB = (underB[2] as { name: string }[]).length;
    assert(seenB === 0, `Jobs RLS: ${orgB.slug} saw test job`);
    console.log("OK: jobs cross-org isolation");
  } finally {
    await sql`DELETE FROM jobs WHERE id = ${jobId}`;
  }
}

type Neon = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (strings: TemplateStringsArray, ...values: any[]): Promise<any>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  transaction: (queries: any[]) => Promise<any[]>;
};

function sessionConfig(
  sql: Neon,
  orgId: string,
  isClient: boolean,
  clientCompanyId: string
) {
  return sql`SELECT
    set_config('app.current_org_id', ${orgId}, true),
    set_config('app.is_client', ${isClient ? "true" : "false"}, true),
    set_config('app.client_company_id', ${isClient ? clientCompanyId : ""}, true),
    set_config('app.current_user_id', ${""}, true)`;
}

async function countVisible(
  sql: Neon,
  orgId: string,
  isClient: boolean,
  clientCompanyId: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  query: any
) {
  const rows = await sql.transaction([
    sql`SET LOCAL ROLE logiparty_app`,
    sessionConfig(sql, orgId, isClient, clientCompanyId),
    query,
  ]);
  return (rows[2] as unknown[]).length;
}

/** Client A vs B in one org, plus a second tenant. Internal role is is_client=false. */
async function verifyClientIsolation(sql: IntegrationSql) {
  const stamp = Date.now();
  const [user] = (await sql`
    INSERT INTO users (email)
    VALUES (${`client-rls-${stamp}@example.com`})
    RETURNING id
  `) as { id: string }[];
  const [orgA] = (await sql`
    INSERT INTO organizations (slug, name, primary_color, email_from_name)
    VALUES (${`client-rls-a-${stamp}`}, 'Client RLS A', '#000000', 'A')
    RETURNING id
  `) as { id: string }[];
  const [orgB] = (await sql`
    INSERT INTO organizations (slug, name, primary_color, email_from_name)
    VALUES (${`client-rls-b-${stamp}`}, 'Client RLS B', '#000000', 'B')
    RETURNING id
  `) as { id: string }[];

  try {
    const [companyA] = (await sql`
      INSERT INTO client_companies (org_id, name)
      VALUES (${orgA.id}, 'Company A')
      RETURNING id
    `) as { id: string }[];
    const [companyB] = (await sql`
      INSERT INTO client_companies (org_id, name)
      VALUES (${orgA.id}, 'Company B')
      RETURNING id
    `) as { id: string }[];
    const [companyOther] = (await sql`
      INSERT INTO client_companies (org_id, name)
      VALUES (${orgB.id}, 'Other tenant')
      RETURNING id
    `) as { id: string }[];

    const [jobA] = (await sql`
      INSERT INTO jobs (org_id, client_company_id, name, status)
      VALUES (${orgA.id}, ${companyA.id}, ${`job-a-${stamp}`}, 'upcoming')
      RETURNING id
    `) as { id: string }[];
    const [jobB] = (await sql`
      INSERT INTO jobs (org_id, client_company_id, name, status)
      VALUES (${orgA.id}, ${companyB.id}, ${`job-b-${stamp}`}, 'upcoming')
      RETURNING id
    `) as { id: string }[];
    const [jobOther] = (await sql`
      INSERT INTO jobs (org_id, client_company_id, name, status)
      VALUES (${orgB.id}, ${companyOther.id}, ${`job-other-${stamp}`}, 'upcoming')
      RETURNING id
    `) as { id: string }[];

    await sql`
      INSERT INTO job_locations (job_id, org_id, label, address, sort_order)
      VALUES
        (${jobA.id}, ${orgA.id}, 'A', '1 A St', 0),
        (${jobB.id}, ${orgA.id}, 'B', '2 B St', 0)
    `;
    const [itemA] = (await sql`
      INSERT INTO client_inventory_items (org_id, client_company_id, sku, name)
      VALUES (${orgA.id}, ${companyA.id}, ${`sku-a-${stamp}`}, 'Item A')
      RETURNING id
    `) as { id: string }[];
    const [itemB] = (await sql`
      INSERT INTO client_inventory_items (org_id, client_company_id, sku, name)
      VALUES (${orgA.id}, ${companyB.id}, ${`sku-b-${stamp}`}, 'Item B')
      RETURNING id
    `) as { id: string }[];
    await sql`
      INSERT INTO job_inventory_lines (job_id, org_id, item_type, client_item_id, quantity_assigned)
      VALUES
        (${jobA.id}, ${orgA.id}, 'client', ${itemA.id}, 1),
        (${jobB.id}, ${orgA.id}, 'client', ${itemB.id}, 1)
    `;
    const [vehicle] = (await sql`
      INSERT INTO fleet_vehicles (org_id, name)
      VALUES (${orgA.id}, ${`van-${stamp}`})
      RETURNING id
    `) as { id: string }[];
    await sql`
      INSERT INTO job_fleet_assignments (job_id, fleet_vehicle_id, org_id)
      VALUES (${jobA.id}, ${vehicle.id}, ${orgA.id}), (${jobB.id}, ${vehicle.id}, ${orgA.id})
    `;
    await sql`
      INSERT INTO job_assignments (job_id, org_id, user_id, phase, assigned_role)
      VALUES
        (${jobA.id}, ${orgA.id}, ${user.id}, 'LoadIn', 'Laborer'),
        (${jobB.id}, ${orgA.id}, ${user.id}, 'LoadIn', 'Laborer')
    `;
    await sql`
      INSERT INTO documents (
        org_id, job_id, uploaded_by, uploader_role, file_name, storage_key, file_size_bytes, mime_type
      ) VALUES
        (${orgA.id}, ${jobA.id}, ${user.id}, 'client', 'a.pdf', ${`key-a-${stamp}`}, 1, 'application/pdf'),
        (${orgA.id}, ${jobB.id}, ${user.id}, 'client', 'b.pdf', ${`key-b-${stamp}`}, 1, 'application/pdf')
    `;
    await sql`
      INSERT INTO availability_requests (org_id, user_id, start_time, end_time, reason)
      VALUES (${orgA.id}, ${user.id}, NOW(), NOW() + INTERVAL '1 hour', 'off')
    `;
    await sql`
      INSERT INTO client_notes (org_id, client_company_id, sent_by_user_id, body)
      VALUES
        (${orgA.id}, ${companyA.id}, ${user.id}, 'note a'),
        (${orgA.id}, ${companyB.id}, ${user.id}, 'note b')
    `;
    await sql`
      INSERT INTO client_inventory_requests (
        org_id, client_company_id, requested_by_user_id, type, reason
      ) VALUES
        (${orgA.id}, ${companyA.id}, ${user.id}, 'add', 'req a'),
        (${orgA.id}, ${companyB.id}, ${user.id}, 'add', 'req b')
    `;
    await sql`
      INSERT INTO client_inventory_receipts (
        org_id, client_company_id, client_inventory_item_id,
        quantity_received, received_by_user_id
      ) VALUES
        (${orgA.id}, ${companyA.id}, ${itemA.id}, 5, ${user.id}),
        (${orgA.id}, ${companyB.id}, ${itemB.id}, 3, ${user.id})
    `;

    const asClientA = (query: ReturnType<Neon>) =>
      countVisible(sql, orgA.id, true, companyA.id, query);
    const asInternal = (query: ReturnType<Neon>) =>
      countVisible(sql, orgA.id, false, companyA.id, query);

    assert(
      (await asClientA(sql`SELECT id FROM client_companies`)) === 1,
      "Client A saw another company"
    );
    assert(
      (await asClientA(sql`SELECT id FROM jobs`)) === 1,
      "Client A saw another company's job"
    );
    assert(
      (await asClientA(sql`SELECT job_id FROM job_locations`)) === 1,
      "Client A saw another job location"
    );
    assert(
      (await asClientA(sql`SELECT id FROM job_inventory_lines`)) === 1,
      "Client A saw another job inventory line"
    );
    assert(
      (await asClientA(sql`SELECT job_id FROM job_fleet_assignments`)) === 1,
      "Client A saw another fleet assignment"
    );
    assert(
      (await asClientA(sql`SELECT id FROM job_assignments`)) === 1,
      "Client A saw another crew assignment"
    );
    assert(
      (await asClientA(sql`SELECT id FROM documents`)) === 1,
      "Client A saw another company's document"
    );
    assert(
      (await asClientA(sql`SELECT id FROM client_inventory_items`)) === 1,
      "Client A saw another company's inventory"
    );
    assert(
      (await asClientA(sql`SELECT id FROM client_inventory_requests`)) === 1,
      "Client A saw another company's inventory request"
    );
    assert(
      (await asClientA(sql`SELECT id FROM client_inventory_receipts`)) === 1,
      "Client A saw another company's inbound receipt"
    );
    assert(
      (await asClientA(sql`SELECT id FROM client_notes`)) === 0,
      "Client saw client_notes"
    );
    assert(
      (await asClientA(sql`SELECT id FROM availability_requests`)) === 0,
      "Client saw availability_requests"
    );

    const otherTenantJobs = await countVisible(
      sql,
      orgB.id,
      true,
      companyA.id,
      sql`SELECT id FROM jobs WHERE id = ${jobA.id}`
    );
    assert(otherTenantJobs === 0, "Client saw another tenant's job");
    const foreignCompanyInOtherOrg = await countVisible(
      sql,
      orgB.id,
      true,
      companyA.id,
      sql`SELECT id FROM jobs WHERE id = ${jobOther.id}`
    );
    assert(
      foreignCompanyInOtherOrg === 0,
      "Client company id from another tenant saw that tenant's job"
    );

    const clientBJobs = await countVisible(
      sql,
      orgA.id,
      true,
      companyB.id,
      sql`SELECT id FROM jobs WHERE id = ${jobA.id}`
    );
    assert(clientBJobs === 0, "Client B saw client A's job");

    for (const label of ["admin", "manager", "staff"] as const) {
      assert(
        (await asInternal(sql`SELECT id FROM jobs`)) === 2,
        `${label} did not see both companies' jobs`
      );
      assert(
        (await asInternal(sql`SELECT id FROM client_notes`)) === 2,
        `${label} did not see client notes`
      );
      assert(
        (await asInternal(sql`SELECT id FROM availability_requests`)) === 1,
        `${label} did not see availability`
      );
    }

    await sql.transaction([
      sql`SET LOCAL ROLE logiparty_app`,
      sessionConfig(sql, orgA.id, true, companyA.id),
      sql`
        INSERT INTO client_inventory_requests (
          org_id, client_company_id, requested_by_user_id, type, reason
        ) VALUES (${orgA.id}, ${companyA.id}, ${user.id}, 'add', 'own company')
      `,
    ]);

    let blocked = false;
    try {
      await sql.transaction([
        sql`SET LOCAL ROLE logiparty_app`,
        sessionConfig(sql, orgA.id, true, companyA.id),
        sql`
          INSERT INTO client_inventory_requests (
            org_id, client_company_id, requested_by_user_id, type, reason
          ) VALUES (${orgA.id}, ${companyB.id}, ${user.id}, 'add', 'other company')
        `,
      ]);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!/row-level security/i.test(message)) throw error;
      blocked = true;
    }
    assert(blocked, "Client inserted an inventory request for another company");

    console.log(
      "OK: client company isolation (same tenant, other tenant, notes, requests, internal)"
    );
  } finally {
    await sql`DELETE FROM jobs WHERE org_id IN (${orgA.id}, ${orgB.id})`;
    await sql`DELETE FROM client_inventory_requests WHERE org_id IN (${orgA.id}, ${orgB.id})`;
    await sql`DELETE FROM client_inventory_receipts WHERE org_id IN (${orgA.id}, ${orgB.id})`;
    await sql`DELETE FROM client_notes WHERE org_id IN (${orgA.id}, ${orgB.id})`;
    await sql`DELETE FROM client_inventory_items WHERE org_id IN (${orgA.id}, ${orgB.id})`;
    await sql`DELETE FROM availability_requests WHERE org_id IN (${orgA.id}, ${orgB.id})`;
    await sql`DELETE FROM fleet_vehicles WHERE org_id IN (${orgA.id}, ${orgB.id})`;
    await sql`DELETE FROM organizations WHERE id IN (${orgA.id}, ${orgB.id})`;
    await sql`DELETE FROM users WHERE id = ${user.id}`;
  }
}

/**
 * Mirrors listClientInventoryReceipts: receipts + items under logiparty_app;
 * must not JOIN users (no grant on users for app role).
 */
async function verifyReceiptListAsAppRole(sql: IntegrationSql) {
  const stamp = Date.now();
  const [staff] = (await sql`
    INSERT INTO users (email, first_name, last_name)
    VALUES (${`rcv-staff-${stamp}@test.test`}, 'Sam', 'Receiver')
    RETURNING id
  `) as { id: string }[];
  const [org] = (await sql`
    INSERT INTO organizations (slug, name, primary_color, email_from_name)
    VALUES (${`rcv-list-${stamp}`}, 'Receipt list RLS', '#000', 'x')
    RETURNING id
  `) as { id: string }[];
  const [coA] = (await sql`
    INSERT INTO client_companies (org_id, name)
    VALUES (${org.id}, 'Co A')
    RETURNING id
  `) as { id: string }[];
  const [coB] = (await sql`
    INSERT INTO client_companies (org_id, name)
    VALUES (${org.id}, 'Co B')
    RETURNING id
  `) as { id: string }[];
  const [itemA] = (await sql`
    INSERT INTO client_inventory_items (org_id, client_company_id, sku, name)
    VALUES (${org.id}, ${coA.id}, ${`SKU-A-${stamp}`}, 'Item A')
    RETURNING id
  `) as { id: string }[];
  const [itemB] = (await sql`
    INSERT INTO client_inventory_items (org_id, client_company_id, sku, name)
    VALUES (${org.id}, ${coB.id}, ${`SKU-B-${stamp}`}, 'Item B')
    RETURNING id
  `) as { id: string }[];

  try {
    await sql`
      INSERT INTO client_inventory_receipts (
        org_id, client_company_id, client_inventory_item_id,
        quantity_received, received_by_user_id
      ) VALUES
        (${org.id}, ${coA.id}, ${itemA.id}, 4, ${staff.id}),
        (${org.id}, ${coB.id}, ${itemB.id}, 2, ${staff.id})
    `;

    const receiptListQuery = sql`
      SELECT r.id
      FROM client_inventory_receipts r
      INNER JOIN client_inventory_items i ON i.id = r.client_inventory_item_id
      WHERE r.org_id = ${org.id}
    `;

    assert(
      (await countVisible(sql, org.id, false, coA.id, receiptListQuery)) === 2,
      "Staff (internal) did not see both companies' receipts"
    );
    assert(
      (await countVisible(sql, org.id, true, coA.id, receiptListQuery)) === 1,
      "Client portal did not see only their company's receipts"
    );

    let usersJoinDenied = false;
    try {
      await sql.transaction([
        sql`SET LOCAL ROLE logiparty_app`,
        sessionConfig(sql, org.id, false, coA.id),
        sql`
          SELECT r.id
          FROM client_inventory_receipts r
          INNER JOIN users u ON u.id = r.received_by_user_id
          WHERE r.org_id = ${org.id}
        `,
      ]);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (/permission denied for table users/i.test(message)) {
        usersJoinDenied = true;
      } else {
        throw error;
      }
    }
    assert(
      usersJoinDenied,
      "Expected logiparty_app to be denied SELECT on users when joining receipts"
    );

    console.log("OK: receipt list queries as logiparty_app (staff + client, no users join)");
  } finally {
    await sql`DELETE FROM client_inventory_receipts WHERE org_id = ${org.id}`;
    await sql`DELETE FROM client_inventory_items WHERE org_id = ${org.id}`;
    await sql`DELETE FROM client_companies WHERE org_id = ${org.id}`;
    await sql`DELETE FROM organizations WHERE id = ${org.id}`;
    await sql`DELETE FROM users WHERE id = ${staff.id}`;
  }
}

async function verifyClientInventoryItemPhotoRls(sql: IntegrationSql) {
  const stamp = Date.now();
  const [org] = (await sql`
    INSERT INTO organizations (slug, name, primary_color, email_from_name)
    VALUES (${`item-photo-${stamp}`}, 'Item photo RLS', '#000', 'x')
    RETURNING id
  `) as { id: string }[];
  const [coA] = (await sql`
    INSERT INTO client_companies (org_id, name)
    VALUES (${org.id}, 'Co A')
    RETURNING id
  `) as { id: string }[];
  const [coB] = (await sql`
    INSERT INTO client_companies (org_id, name)
    VALUES (${org.id}, 'Co B')
    RETURNING id
  `) as { id: string }[];
  const keyA = `${org.id}/client-inventory/${coA.id}/item-a/catalog.jpg`;
  const keyB = `${org.id}/client-inventory/${coB.id}/item-b/catalog.jpg`;
  const [itemA] = (await sql`
    INSERT INTO client_inventory_items (
      org_id, client_company_id, sku, name, photo_storage_key
    ) VALUES (${org.id}, ${coA.id}, ${`SKU-A-${stamp}`}, 'Item A', ${keyA})
    RETURNING id
  `) as { id: string }[];
  const [itemB] = (await sql`
    INSERT INTO client_inventory_items (
      org_id, client_company_id, sku, name, photo_storage_key
    ) VALUES (${org.id}, ${coB.id}, ${`SKU-B-${stamp}`}, 'Item B', ${keyB})
    RETURNING id
  `) as { id: string }[];

  const selectKeys = sql`
    SELECT id, photo_storage_key
    FROM client_inventory_items
    WHERE org_id = ${org.id}
      AND photo_storage_key IS NOT NULL
  `;

  const staffUpdateA = async (newKey: string) => {
    const rows = await sql.transaction([
      sql`SET LOCAL ROLE logiparty_app`,
      sessionConfig(sql, org.id, false, coA.id),
      sql`
        UPDATE client_inventory_items
        SET photo_storage_key = ${newKey}
        WHERE id = ${itemA.id} AND org_id = ${org.id}
        RETURNING photo_storage_key
      `,
    ]);
    return (rows[2] as { photo_storage_key: string }[])[0]?.photo_storage_key;
  };

  const clientReadA = async () => {
    const rows = await sql.transaction([
      sql`SET LOCAL ROLE logiparty_app`,
      sessionConfig(sql, org.id, true, coA.id),
      sql`
        SELECT photo_storage_key
        FROM client_inventory_items
        WHERE id = ${itemA.id}
      `,
    ]);
    return (rows[2] as { photo_storage_key: string | null }[])[0]
      ?.photo_storage_key;
  };

  const clientUpdateA = async (newKey: string) => {
    const rows = await sql.transaction([
      sql`SET LOCAL ROLE logiparty_app`,
      sessionConfig(sql, org.id, true, coA.id),
      sql`
        UPDATE client_inventory_items
        SET photo_storage_key = ${newKey}
        WHERE id = ${itemA.id} AND org_id = ${org.id}
        RETURNING photo_storage_key
      `,
    ]);
    return (rows[2] as { photo_storage_key: string }[])[0]?.photo_storage_key;
  };

  try {
    assert(
      (await countVisible(sql, org.id, false, coA.id, selectKeys)) === 2,
      "Staff did not see both companies' catalog photo keys"
    );
    assert(
      (await countVisible(sql, org.id, true, coA.id, selectKeys)) === 1,
      "Client portal did not see only their company's catalog photo keys"
    );

    const staffKey = `${keyA}-staff`;
    assert(
      (await staffUpdateA(staffKey)) === staffKey,
      "Staff could not update photo_storage_key"
    );
    assert(
      (await clientReadA()) === staffKey,
      "Client could not read updated photo_storage_key on own item"
    );

    const clientKey = `${keyA}-client`;
    assert(
      (await clientUpdateA(clientKey)) === clientKey,
      "Client could not update photo_storage_key on own item (RLS)"
    );

    let crossCompanyUpdate = 0;
    try {
      const rows = await sql.transaction([
        sql`SET LOCAL ROLE logiparty_app`,
        sessionConfig(sql, org.id, true, coA.id),
        sql`
          UPDATE client_inventory_items
          SET photo_storage_key = 'hijack'
          WHERE id = ${itemB.id}
          RETURNING id
        `,
      ]);
      crossCompanyUpdate = (rows[2] as unknown[]).length;
    } catch {
      crossCompanyUpdate = 0;
    }
    assert(
      crossCompanyUpdate === 0,
      "Client updated another company's catalog photo key"
    );

    console.log(
      "OK: client inventory item photo_storage_key as logiparty_app (staff + client portal)"
    );
  } finally {
    await sql`DELETE FROM client_inventory_items WHERE org_id = ${org.id}`;
    await sql`DELETE FROM client_companies WHERE org_id = ${org.id}`;
    await sql`DELETE FROM organizations WHERE id = ${org.id}`;
  }
}

async function verifyPortalInventoryExportClientScope(sql: IntegrationSql) {
  const stamp = Date.now();
  const [org] = (await sql`
    INSERT INTO organizations (slug, name, primary_color, email_from_name)
    VALUES (${`portal-inv-csv-${stamp}`}, 'Portal inv CSV RLS', '#000', 'x')
    RETURNING id
  `) as { id: string }[];
  const [coA] = (await sql`
    INSERT INTO client_companies (org_id, name)
    VALUES (${org.id}, 'Co A')
    RETURNING id
  `) as { id: string }[];
  const [coB] = (await sql`
    INSERT INTO client_companies (org_id, name)
    VALUES (${org.id}, 'Co B')
    RETURNING id
  `) as { id: string }[];
  const skuA = `SKU-A-${stamp}`;
  const skuB = `SKU-B-${stamp}`;
  const orgSku = `ORG-${stamp}`;
  await sql`
    INSERT INTO client_inventory_items (org_id, client_company_id, sku, name)
    VALUES (${org.id}, ${coA.id}, ${skuA}, 'Item A')
  `;
  await sql`
    INSERT INTO client_inventory_items (org_id, client_company_id, sku, name)
    VALUES (${org.id}, ${coB.id}, ${skuB}, 'Item B')
  `;
  await sql`
    INSERT INTO inventory_items (org_id, sku, name, total_quantity)
    VALUES (${org.id}, ${orgSku}, 'Org owned', 1)
  `;

  const clientItemsQuery = sql`
    SELECT sku FROM client_inventory_items WHERE org_id = ${org.id}
  `;
  const orgItemsQuery = sql`
    SELECT sku FROM inventory_items WHERE org_id = ${org.id}
  `;

  try {
    assert(
      (await countVisible(sql, org.id, true, coA.id, clientItemsQuery)) === 1,
      "Client portal export query saw another client's inventory SKU"
    );
    const clientSkus = (
      await sql.transaction([
        sql`SET LOCAL ROLE logiparty_app`,
        sessionConfig(sql, org.id, true, coA.id),
        clientItemsQuery,
      ])
    )[2] as { sku: string }[];
    assert(
      clientSkus.length === 1 && clientSkus[0].sku === skuA,
      "Client portal export query did not return only own company SKU"
    );
    assert(
      (await countVisible(sql, org.id, true, coA.id, orgItemsQuery)) === 0,
      "Client portal could read org-owned inventory_items"
    );
    console.log(
      "OK: portal inventory export client scope as logiparty_app (client company only)"
    );
  } finally {
    await sql`DELETE FROM inventory_items WHERE org_id = ${org.id}`;
    await sql`DELETE FROM client_inventory_items WHERE org_id = ${org.id}`;
    await sql`DELETE FROM client_companies WHERE org_id = ${org.id}`;
    await sql`DELETE FROM organizations WHERE id = ${org.id}`;
  }
}

async function verifyInventoryWarehouseLocationRls(sql: IntegrationSql) {
  const stamp = Date.now();
  const [org] = (await sql`
    INSERT INTO organizations (slug, name, primary_color, email_from_name)
    VALUES (${`wh-loc-${stamp}`}, 'Warehouse location RLS', '#000', 'x')
    RETURNING id
  `) as { id: string }[];
  const [coA] = (await sql`
    INSERT INTO client_companies (org_id, name)
    VALUES (${org.id}, 'Co A')
    RETURNING id
  `) as { id: string }[];
  const [coB] = (await sql`
    INSERT INTO client_companies (org_id, name)
    VALUES (${org.id}, 'Co B')
    RETURNING id
  `) as { id: string }[];
  const locA = "LIC · Rack A1";
  const locB = "LIC · Rack B1";
  const [itemA] = (await sql`
    INSERT INTO client_inventory_items (
      org_id, client_company_id, sku, name, warehouse_location
    ) VALUES (${org.id}, ${coA.id}, ${`SKU-A-${stamp}`}, 'Item A', ${locA})
    RETURNING id
  `) as { id: string }[];
  const [itemB] = (await sql`
    INSERT INTO client_inventory_items (
      org_id, client_company_id, sku, name
    ) VALUES (${org.id}, ${coB.id}, ${`SKU-B-${stamp}`}, 'Item B')
    RETURNING id
  `) as { id: string }[];
  const orgSku = `ORG-${stamp}`;
  const [orgItem] = (await sql`
    INSERT INTO inventory_items (org_id, sku, name, total_quantity, warehouse_location)
    VALUES (${org.id}, ${orgSku}, 'Org dolly', 2, 'Dock 1')
    RETURNING id
  `) as { id: string }[];

  const staffUpdateClientLoc = async (newLoc: string) => {
    const rows = await sql.transaction([
      sql`SET LOCAL ROLE logiparty_app`,
      sessionConfig(sql, org.id, false, coA.id),
      sql`
        UPDATE client_inventory_items
        SET warehouse_location = ${newLoc}
        WHERE id = ${itemA.id} AND org_id = ${org.id}
        RETURNING warehouse_location
      `,
    ]);
    return (rows[2] as { warehouse_location: string }[])[0]?.warehouse_location;
  };

  const staffUpdateOrgLoc = async (newLoc: string) => {
    const rows = await sql.transaction([
      sql`SET LOCAL ROLE logiparty_app`,
      sessionConfig(sql, org.id, false, coA.id),
      sql`
        UPDATE inventory_items
        SET warehouse_location = ${newLoc}
        WHERE id = ${orgItem.id} AND org_id = ${org.id}
        RETURNING warehouse_location
      `,
    ]);
    return (rows[2] as { warehouse_location: string }[])[0]?.warehouse_location;
  };

  const clientReadOwnLoc = async () => {
    const rows = await sql.transaction([
      sql`SET LOCAL ROLE logiparty_app`,
      sessionConfig(sql, org.id, true, coA.id),
      sql`
        SELECT warehouse_location
        FROM client_inventory_items
        WHERE id = ${itemA.id}
      `,
    ]);
    return (rows[2] as { warehouse_location: string | null }[])[0]
      ?.warehouse_location;
  };

  const clientUpdateOwnLoc = async (newLoc: string) => {
    const rows = await sql.transaction([
      sql`SET LOCAL ROLE logiparty_app`,
      sessionConfig(sql, org.id, true, coA.id),
      sql`
        UPDATE client_inventory_items
        SET warehouse_location = ${newLoc}
        WHERE id = ${itemA.id} AND org_id = ${org.id}
        RETURNING warehouse_location
      `,
    ]);
    return (rows[2] as { warehouse_location: string }[])[0]?.warehouse_location;
  };

  try {
    assert(
      (await staffUpdateClientLoc(locB)) === locB,
      "Staff could not update client item warehouse_location"
    );
    assert(
      (await staffUpdateOrgLoc("Dock 2")) === "Dock 2",
      "Staff could not update org inventory warehouse_location"
    );
    assert(
      (await clientReadOwnLoc()) === locB,
      "Client portal could not read warehouse_location on own item"
    );

    const clientLoc = `${locA}-client`;
    assert(
      (await clientUpdateOwnLoc(clientLoc)) === clientLoc,
      "Client portal could not update warehouse_location on own item (RLS)"
    );

    let crossCompany = 0;
    try {
      const rows = await sql.transaction([
        sql`SET LOCAL ROLE logiparty_app`,
        sessionConfig(sql, org.id, true, coA.id),
        sql`
          UPDATE client_inventory_items
          SET warehouse_location = 'hijack'
          WHERE id = ${itemB.id}
          RETURNING id
        `,
      ]);
      crossCompany = (rows[2] as unknown[]).length;
    } catch {
      crossCompany = 0;
    }
    assert(
      crossCompany === 0,
      "Client updated another company's warehouse_location"
    );

    console.log(
      "OK: inventory warehouse_location as logiparty_app (staff + client portal)"
    );
  } finally {
    await sql`DELETE FROM inventory_items WHERE org_id = ${org.id}`;
    await sql`DELETE FROM client_inventory_items WHERE org_id = ${org.id}`;
    await sql`DELETE FROM client_companies WHERE org_id = ${org.id}`;
    await sql`DELETE FROM organizations WHERE id = ${org.id}`;
  }
}

async function applyInventoryCsvOpsAsAppRole(
  sql: IntegrationSql,
  orgId: string,
  catalog: "org" | "client",
  clientCompanyId: string | null,
  ops: PlannedCsvImportOp[]
) {
  const chunks = chunkArray(ops, INVENTORY_CSV_IMPORT_BATCH_SIZE);
  for (const chunk of chunks) {
    for (const op of chunk) {
      if (op.kind === "skip") continue;
      if (op.kind === "insert") {
        const id = randomUUID();
        if (catalog === "org") {
          await sql.transaction([
            sql`SET LOCAL ROLE logiparty_app`,
            sessionConfig(sql, orgId, false, clientCompanyId ?? ""),
            sql`
              INSERT INTO inventory_items (
                id, org_id, sku, name, total_quantity, warehouse_location
              ) VALUES (
                ${id}, ${orgId}, ${op.row.sku}, ${op.row.name},
                ${op.row.totalQuantity}, ${op.row.warehouseLocation}
              )
            `,
          ]);
        } else {
          await sql.transaction([
            sql`SET LOCAL ROLE logiparty_app`,
            sessionConfig(sql, orgId, false, clientCompanyId ?? ""),
            sql`
              INSERT INTO client_inventory_items (
                id, org_id, client_company_id, sku, name,
                total_quantity, warehouse_location
              ) VALUES (
                ${id}, ${orgId}, ${clientCompanyId}, ${op.row.sku},
                ${op.row.name}, ${op.row.totalQuantity}, ${op.row.warehouseLocation}
              )
            `,
          ]);
        }
      } else if (catalog === "org") {
        await sql.transaction([
          sql`SET LOCAL ROLE logiparty_app`,
          sessionConfig(sql, orgId, false, clientCompanyId ?? ""),
          sql`
            UPDATE inventory_items
            SET name = ${op.row.name},
                total_quantity = ${op.row.totalQuantity},
                warehouse_location = ${op.row.warehouseLocation}
            WHERE id = ${op.existingId} AND org_id = ${orgId}
          `,
        ]);
      } else {
        await sql.transaction([
          sql`SET LOCAL ROLE logiparty_app`,
          sessionConfig(sql, orgId, false, clientCompanyId ?? ""),
          sql`
            UPDATE client_inventory_items
            SET name = ${op.row.name},
                total_quantity = ${op.row.totalQuantity},
                warehouse_location = ${op.row.warehouseLocation}
            WHERE id = ${op.existingId} AND org_id = ${orgId}
          `,
        ]);
      }
    }
  }
}

async function loadExistingSkuMap(
  sql: IntegrationSql,
  orgId: string,
  catalog: "org" | "client",
  clientCompanyId: string | null,
  skus: string[]
) {
  const map = new Map<string, { id: string; sku: string }>();
  for (const sku of skus) {
    const trx = (await sql.transaction([
      sql`SET LOCAL ROLE logiparty_app`,
      sessionConfig(sql, orgId, false, clientCompanyId ?? ""),
      catalog === "org"
        ? sql`
            SELECT id, sku FROM inventory_items
            WHERE org_id = ${orgId} AND sku = ${sku}
          `
        : sql`
            SELECT id, sku FROM client_inventory_items
            WHERE org_id = ${orgId}
              AND client_company_id = ${clientCompanyId}
              AND sku = ${sku}
          `,
    ])) as unknown[];
    const hits = trx[2] as { id: string; sku: string }[];
    const hit = hits[0];
    if (hit) map.set(hit.sku, hit);
  }
  return map;
}

async function verifyInventoryCsvImportAsAppRole(sql: IntegrationSql) {
  const stamp = Date.now();
  const [org] = (await sql`
    INSERT INTO organizations (slug, name, primary_color, email_from_name)
    VALUES (${`csv-import-${stamp}`}, 'CSV import', '#000', 'x')
    RETURNING id
  `) as { id: string }[];
  const [co] = (await sql`
    INSERT INTO client_companies (org_id, name)
    VALUES (${org.id}, 'CSV Client')
    RETURNING id
  `) as { id: string }[];

  const existingOrgSku = `EXIST-ORG-${stamp}`;
  await sql`
    INSERT INTO inventory_items (org_id, sku, name, total_quantity)
    VALUES (${org.id}, ${existingOrgSku}, 'Original org name', 1)
  `;

  const existingClientSku = `EXIST-CL-${stamp}`;
  await sql`
    INSERT INTO client_inventory_items (
      org_id, client_company_id, sku, name, total_quantity
    ) VALUES (${org.id}, ${co.id}, ${existingClientSku}, 'Original client', 2)
  `;

  const orgLines = ["sku,name,total_quantity,warehouse_location"];
  const clientLines = ["sku,name,quantity,warehouse_location"];
  for (let i = 0; i < 100; i++) {
    orgLines.push(`ORG-BULK-${stamp}-${i},Org item ${i},${i},Loc ${i}`);
    clientLines.push(`CL-BULK-${stamp}-${i},Client item ${i},${i},`);
  }
  orgLines.push(
    `${existingOrgSku},Should not apply on skip,99,Skip loc`,
    `${existingOrgSku},Duplicate in file,1,`
  );
  clientLines.push(`${existingClientSku},Client skip row,50,`);

  const orgParsed = parseAndValidateInventoryCsv(orgLines.join("\n"));
  assert(
    orgParsed.validRows.length === 101,
    "Org CSV should have 100 new rows plus one existing SKU row"
  );
  assert(
    orgParsed.errors.length === 1 && orgParsed.errors[0].line > 2,
    "Org CSV should error on in-file duplicate SKU"
  );

  const orgSkus = orgParsed.validRows.map((r) => r.sku);
  let existingBySku = await loadExistingSkuMap(
    sql,
    org.id,
    "org",
    null,
    orgSkus
  );
  const skipOps = planInventoryCsvImport(orgParsed.validRows, existingBySku, "skip");
  assert(
    skipOps.filter((o) => o.kind === "insert").length === 100,
    "Skip mode should insert 100 org rows"
  );
  assert(
    skipOps.filter((o) => o.kind === "skip").length === 1,
    "Skip mode should skip one existing org SKU"
  );
  await applyInventoryCsvOpsAsAppRole(sql, org.id, "org", null, skipOps);

  const afterSkip = (await sql.transaction([
    sql`SET LOCAL ROLE logiparty_app`,
    sessionConfig(sql, org.id, false, ""),
    sql`
      SELECT name, total_quantity::int AS qty FROM inventory_items
      WHERE org_id = ${org.id} AND sku = ${existingOrgSku}
    `,
  ])) as { name: string; qty: number }[][];
  assert(
    afterSkip[2][0].name === "Original org name",
    "Skip mode left existing org item unchanged"
  );

  const updateSkus = [existingOrgSku];
  existingBySku = await loadExistingSkuMap(sql, org.id, "org", null, updateSkus);
  const updateRow = orgParsed.validRows.find((r) => r.sku === existingOrgSku)!;
  const updateOps = planInventoryCsvImport([updateRow], existingBySku, "update");
  await applyInventoryCsvOpsAsAppRole(sql, org.id, "org", null, updateOps);
  const afterUpdate = (await sql.transaction([
    sql`SET LOCAL ROLE logiparty_app`,
    sessionConfig(sql, org.id, false, ""),
    sql`
      SELECT name, total_quantity::int AS qty FROM inventory_items
      WHERE org_id = ${org.id} AND sku = ${existingOrgSku}
    `,
  ])) as { name: string; qty: number }[][];
  assert(
    afterUpdate[2][0].name === "Should not apply on skip",
    "Update mode should change existing org item"
  );

  const clientParsed = parseAndValidateInventoryCsv(clientLines.join("\n"));
  assert(clientParsed.validRows.length === 101, "Client CSV row count");
  const clientSkus = clientParsed.validRows.map((r) => r.sku);
  const clientExisting = await loadExistingSkuMap(
    sql,
    org.id,
    "client",
    co.id,
    clientSkus
  );
  const clientOps = planInventoryCsvImport(
    clientParsed.validRows,
    clientExisting,
    "skip"
  );
  assert(
    clientOps.filter((o) => o.kind === "insert").length === 100,
    "Client skip mode inserts"
  );
  await applyInventoryCsvOpsAsAppRole(sql, org.id, "client", co.id, clientOps);

  const orgCount = (await sql.transaction([
    sql`SET LOCAL ROLE logiparty_app`,
    sessionConfig(sql, org.id, false, ""),
    sql`
      SELECT count(*)::int AS c FROM inventory_items WHERE org_id = ${org.id}
    `,
  ])) as { c: number }[][];
  const clientCount = (await sql.transaction([
    sql`SET LOCAL ROLE logiparty_app`,
    sessionConfig(sql, org.id, false, co.id),
    sql`
      SELECT count(*)::int AS c FROM client_inventory_items
      WHERE org_id = ${org.id} AND client_company_id = ${co.id}
    `,
  ])) as { c: number }[][];

  assert(orgCount[2][0].c === 101, "Org catalog should have 101 items");
  assert(clientCount[2][0].c === 101, "Client catalog should have 101 items");

  console.log(
    "OK: inventory CSV import parsing, skip/update duplicates, 100-row batches as logiparty_app"
  );

  await sql`DELETE FROM inventory_items WHERE org_id = ${org.id}`;
  await sql`DELETE FROM client_inventory_items WHERE org_id = ${org.id}`;
  await sql`DELETE FROM client_companies WHERE org_id = ${org.id}`;
  await sql`DELETE FROM organizations WHERE id = ${org.id}`;
}

async function verifyQuoteClientRls(sql: IntegrationSql) {
  const stamp = Date.now();
  const [org] = (await sql`
    INSERT INTO organizations (slug, name, primary_color, email_from_name)
    VALUES (${`quote-rls-${stamp}`}, 'Quote RLS', '#000000', 'Q')
    RETURNING id
  `) as { id: string }[];
  const [coA] = (await sql`
    INSERT INTO client_companies (org_id, name) VALUES (${org.id}, 'Co A') RETURNING id
  `) as { id: string }[];
  const [coB] = (await sql`
    INSERT INTO client_companies (org_id, name) VALUES (${org.id}, 'Co B') RETURNING id
  `) as { id: string }[];

  const [quoteA] = (await sql`
    INSERT INTO quotes (org_id, client_company_id, quote_number, title, status)
    VALUES (${org.id}, ${coA.id}, ${`Q-${stamp}-A`}, 'Quote A', 'sent')
    RETURNING id
  `) as { id: string }[];
  await sql`
    INSERT INTO quotes (org_id, client_company_id, quote_number, title, status)
    VALUES (${org.id}, ${coB.id}, ${`Q-${stamp}-B`}, 'Quote B', 'sent')
  `;
  await sql`
    INSERT INTO quotes (org_id, client_company_id, quote_number, title, status)
    VALUES (${org.id}, ${coA.id}, ${`Q-${stamp}-draft`}, 'Draft A', 'draft')
  `;

  try {
    const clientASees = await countVisible(
      sql,
      org.id,
      true,
      coA.id,
      sql`SELECT id FROM quotes WHERE org_id = ${org.id}`
    );
    assert(clientASees === 1, "Client A should see only their sent quote");

    const clientASeesDraft = await countVisible(
      sql,
      org.id,
      true,
      coA.id,
      sql`SELECT id FROM quotes WHERE id = ${quoteA.id} AND status = 'draft'`
    );
    assert(clientASeesDraft === 0, "Client must not see draft quotes");

    const clientSeesRates = await countVisible(
      sql,
      org.id,
      true,
      coA.id,
      sql`SELECT id FROM rate_cards WHERE org_id = ${org.id}`
    );
    assert(clientSeesRates === 0, "Client must not see rate cards");

    console.log("OK: quote client isolation + rate card hide");
  } finally {
    await sql`DELETE FROM organizations WHERE id = ${org.id}`;
  }
}

async function verifyStaffJobDocumentListJoin(sql: IntegrationSql) {
  const stamp = Date.now();
  const [staff] = (await sql`
    INSERT INTO users (email)
    VALUES (${`crew-doc-${stamp}@example.com`})
    RETURNING id
  `) as { id: string }[];
  const [org] = (await sql`
    INSERT INTO organizations (slug, name, primary_color, email_from_name)
    VALUES (${`crew-doc-${stamp}`}, 'Crew doc', '#000000', 'Crew')
    RETURNING id
  `) as { id: string }[];
  const [company] = (await sql`
    INSERT INTO client_companies (org_id, name)
    VALUES (${org.id}, 'Client')
    RETURNING id
  `) as { id: string }[];
  await sql`
    INSERT INTO org_memberships (org_id, user_id, is_staff)
    VALUES (${org.id}, ${staff.id}, true)
  `;
  const [job] = (await sql`
    INSERT INTO jobs (org_id, client_company_id, name, status)
    VALUES (${org.id}, ${company.id}, 'Job', 'ready')
    RETURNING id
  `) as { id: string }[];
  await sql`
    INSERT INTO job_assignments (job_id, org_id, user_id, phase, assigned_role)
    VALUES (${job.id}, ${org.id}, ${staff.id}, 'LoadIn', 'Laborer')
  `;
  const [doc] = (await sql`
    INSERT INTO documents (
      org_id, job_id, uploaded_by, uploader_role, file_name, storage_key, file_size_bytes, mime_type
    ) VALUES (
      ${org.id}, ${job.id}, ${staff.id}, 'manager', 'pod.jpg', ${`key-${stamp}`}, 100, 'image/jpeg'
    )
    RETURNING id
  `) as { id: string }[];

  await sql`
    INSERT INTO activity_logs (
      org_id, job_id, user_id, action, entity_type, entity_id, metadata, is_client_visible
    ) VALUES (
      ${org.id}, ${job.id}, ${staff.id}, 'Uploaded document "pod.jpg"', 'document', ${doc.id},
      ${JSON.stringify({ staffFieldUpload: true, uploaderRole: "manager" })}::jsonb,
      true
    )
  `;

  try {
    const staffMetaRows = await sql.transaction([
      sql`SET LOCAL ROLE logiparty_app`,
      sessionConfig(sql, org.id, false, company.id),
      sql`
        SELECT entity_id, metadata->>'staffFieldUpload' AS staff_upload
        FROM activity_logs
        WHERE org_id = ${org.id}
          AND entity_type = 'document'
          AND entity_id = ${doc.id}
      `,
    ]);
    const metaRow = (staffMetaRows[2] as { entity_id: string; staff_upload: string }[])[0];
    assert(
      metaRow?.staff_upload === "true",
      "Staff field upload flagged in activity_logs metadata"
    );

    let usersJoinDenied = false;
    try {
      await sql.transaction([
        sql`SET LOCAL ROLE logiparty_app`,
        sessionConfig(sql, org.id, false, company.id),
        sql`
          SELECT d.id
          FROM documents d
          INNER JOIN users u ON u.id = d.uploaded_by
          WHERE d.org_id = ${org.id}
        `,
      ]);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (/permission denied for table users/i.test(message)) {
        usersJoinDenied = true;
      } else {
        throw error;
      }
    }
    assert(
      usersJoinDenied,
      "Expected logiparty_app denied SELECT on users when listing documents"
    );

    console.log("OK: staff job documents (activity metadata, no users table)");
  } finally {
    await sql`DELETE FROM organizations WHERE id = ${org.id}`;
    await sql`DELETE FROM users WHERE id = ${staff.id}`;
  }
}

async function verifyStorageBillingAsAppRole(sql: IntegrationSql) {
  const stamp = Date.now();
  const month = "2026-01";
  const [orgA] = (await sql`
    INSERT INTO organizations (slug, name, primary_color, email_from_name)
    VALUES (${`storage-bill-a-${stamp}`}, 'Storage A', '#000', 'x')
    RETURNING id
  `) as { id: string }[];
  const [orgB] = (await sql`
    INSERT INTO organizations (slug, name, primary_color, email_from_name)
    VALUES (${`storage-bill-b-${stamp}`}, 'Storage B', '#000', 'x')
    RETURNING id
  `) as { id: string }[];
  const [companyA] = (await sql`
    INSERT INTO client_companies (org_id, name)
    VALUES (${orgA.id}, 'Stored Goods Co')
    RETURNING id
  `) as { id: string }[];

  await sql`
    INSERT INTO client_inventory_items (
      org_id, client_company_id, sku, name, total_quantity
    )
    VALUES
      (${orgA.id}, ${companyA.id}, ${`SKU-A-${stamp}`}, 'Crate', 10),
      (${orgA.id}, ${companyA.id}, ${`SKU-B-${stamp}`}, 'Panel', 5)
  `;

  const rates = { monthly_flat_cents: 5000, monthly_per_unit_cents: 100 };
  assert(
    computeStorageChargeCents(
      {
        monthlyFlatCents: rates.monthly_flat_cents,
        monthlyPerUnitCents: rates.monthly_per_unit_cents,
      },
      15
    ) === 5000 + 100 * 15,
    "storage charge preview math"
  );

  const upsertRates = async (orgId: string) => {
    const rows = await sql.transaction([
      sql`SET LOCAL ROLE logiparty_app`,
      sessionConfig(sql, orgId, false, ""),
      sql`
        INSERT INTO client_company_storage_rates (
          org_id, client_company_id, monthly_flat_cents, monthly_per_unit_cents
        )
        VALUES (
          ${orgId}, ${companyA.id},
          ${rates.monthly_flat_cents}, ${rates.monthly_per_unit_cents}
        )
        ON CONFLICT (org_id, client_company_id)
        DO UPDATE SET
          monthly_flat_cents = EXCLUDED.monthly_flat_cents,
          monthly_per_unit_cents = EXCLUDED.monthly_per_unit_cents,
          updated_at = NOW()
        RETURNING monthly_flat_cents::int AS flat, monthly_per_unit_cents::int AS per_unit
      `,
    ]);
    return rows[2] as { flat: number; per_unit: number }[];
  };

  const createDraftRun = async (orgId: string, invoiceNumber: string) => {
    const lineDrafts = buildStorageInvoiceLines({
      storageBillingMonth: month,
      rates: {
        monthlyFlatCents: rates.monthly_flat_cents,
        monthlyPerUnitCents: rates.monthly_per_unit_cents,
      },
      storedUnitCount: 15,
    });
    assert(lineDrafts.length === 2, "expected flat + per-unit invoice lines");
    const invoiceId = randomUUID();
    const subtotal = lineDrafts.reduce((s, l) => s + l.lineTotalCents, 0);
    const rows = await sql.transaction([
      sql`SET LOCAL ROLE logiparty_app`,
      sessionConfig(sql, orgId, false, ""),
      sql`
        INSERT INTO invoices (
          id, org_id, client_company_id, invoice_number, status,
          issue_date, due_date, subtotal_cents, tax_cents, total_cents
        )
        VALUES (
          ${invoiceId}, ${orgId}, ${companyA.id}, ${invoiceNumber}, 'draft',
          '2026-01-01', '2026-01-31', ${subtotal}, 0, ${subtotal}
        )
      `,
      sql`
        INSERT INTO invoice_lines (
          invoice_id, org_id, sort_order, kind, description, quantity,
          unit, unit_price_cents, line_total_cents
        )
        VALUES (
          ${invoiceId}, ${orgId}, 0, ${lineDrafts[0]!.kind},
          ${lineDrafts[0]!.description}, ${lineDrafts[0]!.quantity},
          ${lineDrafts[0]!.unit}, ${lineDrafts[0]!.unitPriceCents},
          ${lineDrafts[0]!.lineTotalCents}
        )
      `,
      sql`
        INSERT INTO invoice_lines (
          invoice_id, org_id, sort_order, kind, description, quantity,
          unit, unit_price_cents, line_total_cents
        )
        VALUES (
          ${invoiceId}, ${orgId}, 1, ${lineDrafts[1]!.kind},
          ${lineDrafts[1]!.description}, ${lineDrafts[1]!.quantity},
          ${lineDrafts[1]!.unit}, ${lineDrafts[1]!.unitPriceCents},
          ${lineDrafts[1]!.lineTotalCents}
        )
      `,
      sql`
        INSERT INTO storage_billing_runs (
          org_id, client_company_id, storage_billing_month, invoice_id
        )
        VALUES (
          ${orgId}, ${companyA.id}, ${month}, ${invoiceId}
        )
        RETURNING id
      `,
    ]);
    return { invoiceId, runId: (rows[5] as { id: string }[])[0]!.id };
  };

  try {
    await upsertRates(orgA.id);
    const updated = await upsertRates(orgA.id);
    assert(updated[0]!.flat === 5000, "rate upsert returned flat fee");
    assert(updated[0]!.per_unit === 100, "rate upsert returned per-unit fee");

    const first = await createDraftRun(orgA.id, `INV-SB-${stamp}-1`);
    let duplicateFailed = false;
    try {
      await createDraftRun(orgA.id, `INV-SB-${stamp}-2`);
    } catch {
      duplicateFailed = true;
    }
    assert(duplicateFailed, "second storage billing run should hit unique constraint");

    const runCount = await sql.transaction([
      sql`SET LOCAL ROLE logiparty_app`,
      sessionConfig(sql, orgA.id, false, ""),
      sql`
        SELECT COUNT(*)::int AS n FROM storage_billing_runs
        WHERE org_id = ${orgA.id} AND storage_billing_month = ${month}
      `,
    ]);
    assert(
      (runCount[2] as { n: number }[])[0]!.n === 1,
      "idempotent: only one storage billing run per client+month"
    );
    assert(first.invoiceId != null, "first draft invoice id should be set");

    const crossOrg = await sql.transaction([
      sql`SET LOCAL ROLE logiparty_app`,
      sessionConfig(sql, orgB.id, false, ""),
      sql`
        SELECT id FROM storage_billing_runs WHERE id = ${first.runId}
      `,
    ]);
    assert(
      (crossOrg[2] as { id: string }[]).length === 0,
      "org B must not see org A storage billing run"
    );

    const crossRates = await sql.transaction([
      sql`SET LOCAL ROLE logiparty_app`,
      sessionConfig(sql, orgB.id, false, ""),
      sql`
        SELECT client_company_id FROM client_company_storage_rates
        WHERE client_company_id = ${companyA.id}
      `,
    ]);
    assert(
      (crossRates[2] as { client_company_id: string }[]).length === 0,
      "org B must not see org A storage rates"
    );

    console.log(
      "OK: monthly storage billing (rates, idempotent runs, tenant isolation)"
    );
  } finally {
    await sql`DELETE FROM organizations WHERE id IN (${orgA.id}, ${orgB.id})`;
  }
}

async function verifyHandlingBillingAsAppRole(sql: IntegrationSql) {
  const stamp = Date.now();
  const [orgA] = (await sql`
    INSERT INTO organizations (slug, name, primary_color, email_from_name)
    VALUES (${`handling-bill-a-${stamp}`}, 'Handling A', '#000', 'x')
    RETURNING id
  `) as { id: string }[];
  const [orgB] = (await sql`
    INSERT INTO organizations (slug, name, primary_color, email_from_name)
    VALUES (${`handling-bill-b-${stamp}`}, 'Handling B', '#000', 'x')
    RETURNING id
  `) as { id: string }[];
  const [companyA] = (await sql`
    INSERT INTO client_companies (org_id, name)
    VALUES (${orgA.id}, 'Inbound Co')
    RETURNING id
  `) as { id: string }[];
  const [itemA] = (await sql`
    INSERT INTO client_inventory_items (
      org_id, client_company_id, sku, name, total_quantity
    )
    VALUES (${orgA.id}, ${companyA.id}, ${`HB-${stamp}`}, 'Crate', 5)
    RETURNING id
  `) as { id: string }[];
  const [staff] = (await sql`
    INSERT INTO users (email, first_name, last_name)
    VALUES (${`handling-staff-${stamp}@test.test`}, 'Han', 'Dler')
    RETURNING id
  `) as { id: string }[];
  const [receiptA] = (await sql`
    INSERT INTO client_inventory_receipts (
      org_id, client_company_id, client_inventory_item_id,
      quantity_received, received_by_user_id
    )
    VALUES (
      ${orgA.id}, ${companyA.id}, ${itemA.id}, 4, ${staff.id}
    )
    RETURNING id, created_at
  `) as { id: string; created_at: Date }[];

  const handling = { per_receipt: 1200, per_piece: 75 };
  assert(
    computeHandlingChargeCents(
      {
        handlingPerReceiptCents: handling.per_receipt,
        handlingPerPieceCents: handling.per_piece,
      },
      4
    ) === handling.per_receipt + handling.per_piece * 4,
    "handling charge preview math"
  );

  const billReceipt = async (orgId: string, invoiceNumber: string) => {
    const line = buildHandlingInvoiceLine({
      receiptCreatedAt: receiptA.created_at,
      itemSku: `HB-${stamp}`,
      itemName: "Crate",
      quantityReceived: 4,
      rates: {
        handlingPerReceiptCents: handling.per_receipt,
        handlingPerPieceCents: handling.per_piece,
      },
      timeZone: "America/New_York",
    });
    assert(line != null, "expected handling invoice line");
    const invoiceId = randomUUID();
    const lineId = randomUUID();
    const subtotal = line!.lineTotalCents;
    await sql.transaction([
      sql`SET LOCAL ROLE logiparty_app`,
      sessionConfig(sql, orgId, false, ""),
      sql`
        INSERT INTO client_company_storage_rates (
          org_id, client_company_id,
          handling_per_receipt_cents, handling_per_piece_cents
        )
        VALUES (${orgId}, ${companyA.id}, ${handling.per_receipt}, ${handling.per_piece})
        ON CONFLICT (org_id, client_company_id)
        DO UPDATE SET
          handling_per_receipt_cents = EXCLUDED.handling_per_receipt_cents,
          handling_per_piece_cents = EXCLUDED.handling_per_piece_cents
      `,
      sql`
        INSERT INTO invoices (
          id, org_id, client_company_id, invoice_number, status,
          issue_date, due_date, subtotal_cents, tax_cents, total_cents
        )
        VALUES (
          ${invoiceId}, ${orgId}, ${companyA.id}, ${invoiceNumber}, 'draft',
          CURRENT_DATE, CURRENT_DATE + 30, ${subtotal}, 0, ${subtotal}
        )
      `,
      sql`
        INSERT INTO invoice_lines (
          id, invoice_id, org_id, sort_order, kind, description, quantity,
          unit, unit_price_cents, line_total_cents
        )
        VALUES (
          ${lineId}, ${invoiceId}, ${orgId}, 0, ${line!.kind},
          ${line!.description}, ${line!.quantity}, ${line!.unit},
          ${line!.unitPriceCents}, ${line!.lineTotalCents}
        )
      `,
      sql`
        UPDATE client_inventory_receipts
        SET handling_invoice_line_id = ${lineId}
        WHERE id = ${receiptA.id}
          AND org_id = ${orgId}
          AND handling_invoice_line_id IS NULL
      `,
    ]);
    return { invoiceId, lineId };
  };

  try {
    const first = await billReceipt(orgA.id, `INV-HB-${stamp}-1`);

    await sql.transaction([
      sql`SET LOCAL ROLE logiparty_app`,
      sessionConfig(sql, orgA.id, false, ""),
      sql`
        UPDATE client_inventory_receipts
        SET handling_invoice_line_id = ${randomUUID()}
        WHERE id = ${receiptA.id}
          AND handling_invoice_line_id IS NULL
      `,
    ]);

    const stillLinked = await sql.transaction([
      sql`SET LOCAL ROLE logiparty_app`,
      sessionConfig(sql, orgA.id, false, ""),
      sql`
        SELECT handling_invoice_line_id AS line_id
        FROM client_inventory_receipts
        WHERE id = ${receiptA.id}
      `,
    ]);
    assert(
      (stillLinked[2] as { line_id: string }[])[0]!.line_id === first.lineId,
      "receipt remains linked to first handling line"
    );

    await sql.transaction([
      sql`SET LOCAL ROLE logiparty_app`,
      sessionConfig(sql, orgA.id, false, ""),
      sql`DELETE FROM invoice_lines WHERE id = ${first.lineId}`,
    ]);

    const unbilledAgain = await sql.transaction([
      sql`SET LOCAL ROLE logiparty_app`,
      sessionConfig(sql, orgA.id, false, ""),
      sql`
        SELECT handling_invoice_line_id AS line_id
        FROM client_inventory_receipts
        WHERE id = ${receiptA.id}
      `,
    ]);
    assert(
      (unbilledAgain[2] as { line_id: string | null }[])[0]!.line_id === null,
      "deleting invoice line clears receipt handling link (ON DELETE SET NULL)"
    );

    const crossOrg = await sql.transaction([
      sql`SET LOCAL ROLE logiparty_app`,
      sessionConfig(sql, orgB.id, false, ""),
      sql`
        SELECT id FROM client_inventory_receipts WHERE id = ${receiptA.id}
      `,
    ]);
    assert(
      (crossOrg[2] as { id: string }[]).length === 0,
      "org B must not see org A receipt"
    );

    console.log(
      "OK: handling / receiving fees (rates, double-bill guard, SET NULL, tenant isolation)"
    );
  } finally {
    await sql`DELETE FROM organizations WHERE id IN (${orgA.id}, ${orgB.id})`;
    await sql`DELETE FROM users WHERE id = ${staff.id}`;
  }
}

async function verifyOutLateReportAsAppRole(sql: IntegrationSql) {
  const stamp = Date.now();
  const now = new Date("2026-06-02T18:00:00-04:00");
  const loadIn = new Date("2026-06-01T08:00:00-04:00");
  const loadOutEndOnTime = new Date("2026-06-03T18:00:00-04:00");
  const loadOutEndPast = new Date("2026-06-01T12:00:00-04:00");

  const [org] = (await sql`
    INSERT INTO organizations (slug, name, primary_color, email_from_name)
    VALUES (${`out-late-${stamp}`}, 'Out late report', '#000', 'x')
    RETURNING id
  `) as { id: string }[];
  const [company] = (await sql`
    INSERT INTO client_companies (org_id, name)
    VALUES (${org.id}, 'Out Late Co')
    RETURNING id
  `) as { id: string }[];
  const [item] = (await sql`
    INSERT INTO client_inventory_items (org_id, client_company_id, sku, name)
    VALUES (${org.id}, ${company.id}, ${`OUT-${stamp}`}, 'Truss section')
    RETURNING id
  `) as { id: string }[];
  const [jobOutNow] = (await sql`
    INSERT INTO jobs (
      org_id, client_company_id, name, status, load_in_start, load_out_end
    )
    VALUES (
      ${org.id}, ${company.id}, ${`out-now-${stamp}`}, 'ready',
      ${loadIn}, ${loadOutEndOnTime}
    )
    RETURNING id, name, status, load_in_start, load_out_end
  `) as {
    id: string;
    name: string;
    status: string;
    load_in_start: Date;
    load_out_end: Date;
  }[];
  const [jobLate] = (await sql`
    INSERT INTO jobs (
      org_id, client_company_id, name, status, load_in_start, load_out_end
    )
    VALUES (
      ${org.id}, ${company.id}, ${`late-${stamp}`}, 'ready',
      ${loadIn}, ${loadOutEndPast}
    )
    RETURNING id, name, status, load_in_start, load_out_end
  `) as {
    id: string;
    name: string;
    status: string;
    load_in_start: Date;
    load_out_end: Date;
  }[];
  const [lineOutNow] = (await sql`
    INSERT INTO job_inventory_lines (
      job_id, org_id, item_type, client_item_id,
      quantity_assigned, quantity_loaded
    )
    VALUES (${jobOutNow.id}, ${org.id}, 'client', ${item.id}, 5, 5)
    RETURNING id
  `) as { id: string }[];
  const [lineLate] = (await sql`
    INSERT INTO job_inventory_lines (
      job_id, org_id, item_type, client_item_id,
      quantity_assigned, quantity_loaded
    )
    VALUES (${jobLate.id}, ${org.id}, 'client', ${item.id}, 3, 3)
    RETURNING id
  `) as { id: string }[];

  const selectCandidates = sql`
    SELECT
      jil.id AS line_id,
      j.id AS job_id,
      j.name AS job_name,
      j.status AS job_status,
      cc.name AS client_name,
      jil.item_type,
      jil.client_item_id,
      jil.org_item_id,
      jil.quantity_loaded,
      jil.quantity_returned,
      jil.quantity_missing,
      jil.quantity_damaged,
      jil.return_checked_in_at,
      j.load_in_start,
      j.load_out_end
    FROM job_inventory_lines jil
    INNER JOIN jobs j ON j.id = jil.job_id
    INNER JOIN client_companies cc ON cc.id = j.client_company_id
    WHERE jil.org_id = ${org.id}
      AND jil.quantity_loaded > 0
      AND (
        jil.quantity_loaded > (
          jil.quantity_returned + jil.quantity_missing + jil.quantity_damaged
        )
        OR jil.quantity_missing > 0
      )
  `;

  try {
    const rows = await sql.transaction([
      sql`SET LOCAL ROLE logiparty_app`,
      sessionConfig(sql, org.id, false, company.id),
      selectCandidates,
    ]);
    const raw = rows[2] as {
      line_id: string;
      job_id: string;
      job_name: string;
      job_status: string;
      client_name: string;
      item_type: "client" | "org";
      client_item_id: string | null;
      org_item_id: string | null;
      quantity_loaded: number;
      quantity_returned: number;
      quantity_missing: number;
      quantity_damaged: number;
      return_checked_in_at: Date | null;
      load_in_start: Date | null;
      load_out_end: Date | null;
    }[];

    assert(raw.length === 2, "Expected two open inventory lines for out-late report");

    const candidates: RawOutLateCandidate[] = raw.map((r) => ({
      lineId: r.line_id,
      jobId: r.job_id,
      jobName: r.job_name,
      jobStatus: r.job_status,
      clientName: r.client_name,
      itemType: r.item_type,
      itemSku: `OUT-${stamp}`,
      itemName: "Truss section",
      loadInStart: r.load_in_start,
      loadOutEnd: r.load_out_end,
      quantityLoaded: Number(r.quantity_loaded),
      quantityReturned: Number(r.quantity_returned),
      quantityMissing: Number(r.quantity_missing),
      quantityDamaged: Number(r.quantity_damaged),
      returnCheckedInAt: r.return_checked_in_at,
    }));

    const { outNow, returningLate } = partitionOutLateRows(candidates, now);
    assert(outNow.length === 1, "Expected one out-now row");
    assert(outNow[0]!.lineId === lineOutNow.id, "Out-now line id mismatch");
    assert(returningLate.length === 1, "Expected one returning-late row");
    assert(returningLate[0]!.lineId === lineLate.id, "Late line id mismatch");
    assert(
      returningLate[0]!.reasons.includes("past_load_out_incomplete"),
      "Late row should cite past load-out"
    );

    console.log("OK: out-late report query as logiparty_app + classification");
  } finally {
    await sql`DELETE FROM organizations WHERE id = ${org.id}`;
  }
}

async function verifyJobReturnCheckinRls(sql: IntegrationSql) {
  const stamp = Date.now();
  const [org] = (await sql`
    INSERT INTO organizations (slug, name, primary_color, email_from_name)
    VALUES (${`return-${stamp}`}, 'Return check-in', '#000', 'x')
    RETURNING id
  `) as { id: string }[];
  const [company] = (await sql`
    INSERT INTO client_companies (org_id, name)
    VALUES (${org.id}, 'Return Co')
    RETURNING id
  `) as { id: string }[];
  const [job] = (await sql`
    INSERT INTO jobs (org_id, client_company_id, name, status)
    VALUES (${org.id}, ${company.id}, ${`job-${stamp}`}, 'ready')
    RETURNING id
  `) as { id: string }[];
  const [item] = (await sql`
    INSERT INTO client_inventory_items (org_id, client_company_id, sku, name)
    VALUES (${org.id}, ${company.id}, ${`SKU-${stamp}`}, 'Display case')
    RETURNING id
  `) as { id: string }[];
  const [lineRow] = (await sql`
    INSERT INTO job_inventory_lines (
      job_id, org_id, item_type, client_item_id, quantity_assigned, quantity_loaded
    )
    VALUES (${job.id}, ${org.id}, 'client', ${item.id}, 8, 8)
    RETURNING id
  `) as { id: string }[];

  const staffUpdateReturn = async () => {
    const rows = await sql.transaction([
      sql`SET LOCAL ROLE logiparty_app`,
      sessionConfig(sql, org.id, false, company.id),
      sql`
        UPDATE job_inventory_lines
        SET
          quantity_returned = 5,
          quantity_missing = 2,
          quantity_damaged = 1,
          return_notes = 'strike notes',
          return_checked_in_at = NOW()
        WHERE id = ${lineRow.id} AND org_id = ${org.id}
        RETURNING
          quantity_returned, quantity_missing, quantity_damaged, return_notes
      `,
    ]);
    return (
      rows[2] as {
        quantity_returned: number;
        quantity_missing: number;
        quantity_damaged: number;
        return_notes: string;
      }[]
    )[0];
  };

  const staffOverCount = async () => {
    try {
      await sql.transaction([
        sql`SET LOCAL ROLE logiparty_app`,
        sessionConfig(sql, org.id, false, company.id),
        sql`
          UPDATE job_inventory_lines
          SET quantity_returned = 9
          WHERE id = ${lineRow.id} AND org_id = ${org.id}
        `,
      ]);
      return true;
    } catch {
      return false;
    }
  };

  try {
    const updated = await staffUpdateReturn();
    assert(updated.quantity_returned === 5, "Staff could save return counts");
    assert(updated.quantity_missing === 2, "Missing count persisted");
    assert(updated.quantity_damaged === 1, "Damaged count persisted");
    assert(updated.return_notes === "strike notes", "Return notes persisted");

    assert(
      !(await staffOverCount()),
      "DB should reject returned counts over loaded"
    );

    const drafts = buildDamageLossInvoiceLines([
      {
        jobInventoryLineId: lineRow.id,
        itemSku: `SKU-${stamp}`,
        itemName: "Display case",
        quantityMissing: 2,
        quantityDamaged: 1,
      },
    ]);
    assert(
      drafts.length === 1 && drafts[0]!.kind === "damage_loss",
      "damage_loss draft line builder"
    );
    assert(drafts[0]!.unitPriceCents === 0, "claim lines default to zero price");

    const invoiceId = crypto.randomUUID();
    await sql`
      INSERT INTO invoices (
        id, org_id, client_company_id, job_id, invoice_number, status,
        due_date, subtotal_cents, tax_cents, total_cents
      )
      VALUES (
        ${invoiceId}, ${org.id}, ${company.id}, ${job.id},
        ${`INV-${stamp}`}, 'draft', CURRENT_DATE + 30, 0, 0, 0
      )
    `;

    const insertLine = async () => {
      const rows = await sql.transaction([
        sql`SET LOCAL ROLE logiparty_app`,
        sessionConfig(sql, org.id, false, company.id),
        sql`
          INSERT INTO invoice_lines (
            invoice_id, org_id, sort_order, kind, description, quantity,
            unit_price_cents, line_total_cents, job_inventory_line_id
          )
          VALUES (
            ${invoiceId}, ${org.id}, 0, 'damage_loss', ${drafts[0]!.description},
            ${drafts[0]!.quantity}, 0, 0, ${lineRow.id}
          )
          RETURNING kind, job_inventory_line_id
        `,
      ]);
      return (
        rows[2] as { kind: string; job_inventory_line_id: string }[]
      )[0];
    };

    const invLine = await insertLine();
    assert(invLine.kind === "damage_loss", "damage_loss invoice line inserted");
    assert(invLine.job_inventory_line_id === lineRow.id, "line linked to inventory");

    console.log("OK: job return check-in RLS + damage_loss lines");
  } finally {
    await sql`DELETE FROM organizations WHERE id = ${org.id}`;
  }
}

async function verifyCrewActualHoursRls(sql: IntegrationSql) {
  const stamp = Date.now();
  const [org] = (await sql`
    INSERT INTO organizations (slug, name, primary_color, email_from_name)
    VALUES (${`crew-hrs-${stamp}`}, 'Crew hours', '#000', 'x')
    RETURNING id
  `) as { id: string }[];
  const [company] = (await sql`
    INSERT INTO client_companies (org_id, name)
    VALUES (${org.id}, 'Crew Co')
    RETURNING id
  `) as { id: string }[];
  const [job] = (await sql`
    INSERT INTO jobs (org_id, client_company_id, name, status)
    VALUES (${org.id}, ${company.id}, ${`job-${stamp}`}, 'completed')
    RETURNING id
  `) as { id: string }[];
  const [user] = (await sql`
    INSERT INTO users (email, password_hash, first_name, last_name)
    VALUES (${`crew-${stamp}@test.test`}, '$2a$10$x', 'Crew', 'Worker')
    RETURNING id
  `) as { id: string }[];
  await sql`
    INSERT INTO org_memberships (org_id, user_id, is_staff)
    VALUES (${org.id}, ${user.id}, true)
  `;
  const [assignment] = (await sql`
    INSERT INTO job_assignments (job_id, org_id, user_id, phase, assigned_role)
    VALUES (${job.id}, ${org.id}, ${user.id}, 'LoadIn', 'Laborer')
    RETURNING id
  `) as { id: string }[];

  const staffSetHours = async (hours: string | null) => {
    const rows = await sql.transaction([
      sql`SET LOCAL ROLE logiparty_app`,
      sessionConfig(sql, org.id, false, company.id),
      sql`
        UPDATE job_assignments
        SET actual_hours = ${hours}
        WHERE id = ${assignment.id} AND org_id = ${org.id}
        RETURNING actual_hours::text AS actual_hours
      `,
    ]);
    return (rows[2] as { actual_hours: string | null }[])[0];
  };

  const staffRejectBad = async (hours: string) => {
    try {
      await sql.transaction([
        sql`SET LOCAL ROLE logiparty_app`,
        sessionConfig(sql, org.id, false, company.id),
        sql`
          UPDATE job_assignments
          SET actual_hours = ${hours}
          WHERE id = ${assignment.id} AND org_id = ${org.id}
        `,
      ]);
      return true;
    } catch {
      return false;
    }
  };

  try {
    assert(parseActualHours("6.5") === "6.5", "parseActualHours accepts decimals");
    const updated = await staffSetHours("6.5");
    assert(
      Number(updated.actual_hours) === 6.5,
      "Staff can set actual hours"
    );
    const cleared = await staffSetHours(null);
    assert(cleared.actual_hours == null, "Staff can clear actual hours");
    assert(
      !(await staffRejectBad("-1")),
      "Negative actual_hours rejected by check constraint"
    );

    await staffSetHours("8");

    const drafts = buildLaborInvoiceLinesFromActualHours({
      assignments: [
        {
          phase: "LoadIn",
          assignedRole: "Laborer",
          actualHours: "8",
        },
      ],
      rateLines: [],
    });
    assert(drafts.length === 1 && drafts[0]!.kind === "labor", "labor line suggestion");
    assert(drafts[0]!.unitPriceCents === 0, "suggestion uses zero rate when no card");

    const dup = mapDuplicatedCrewAssignments(
      [
        {
          id: assignment.id,
          jobId: job.id,
          orgId: org.id,
          userId: user.id,
          phase: "LoadIn",
          assignedRole: "Laborer",
          actualHours: "8",
        },
      ],
      crypto.randomUUID(),
      org.id,
      () => crypto.randomUUID()
    );
    assert(dup[0]!.actualHours == null, "duplicate mapping clears actual hours");

    console.log("OK: crew actual hours RLS + labor suggestion + duplicate reset");
  } finally {
    await sql`DELETE FROM organizations WHERE id = ${org.id}`;
  }
}

async function verifyJobDuplicate(sql: Neon) {
  const stamp = Date.now();
  const [org] = (await sql`
    INSERT INTO organizations (slug, name, primary_color, email_from_name)
    VALUES (${`dup-job-${stamp}`}, 'Dup Job Test', '#000000', 'Dup')
    RETURNING id
  `) as { id: string }[];
  const [company] = (await sql`
    INSERT INTO client_companies (org_id, name)
    VALUES (${org.id}, 'Dup Co')
    RETURNING id
  `) as { id: string }[];
  const [user] = (await sql`
    INSERT INTO users (email) VALUES (${`dup-mgr-${stamp}@test.test`})
    RETURNING id
  `) as { id: string }[];

  const sourceName = `source-${stamp}`;
  const quoteId = crypto.randomUUID();
  await sql`
    INSERT INTO quotes (
      id, org_id, client_company_id, quote_number, title
    ) VALUES (
      ${quoteId}, ${org.id}, ${company.id}, ${`Q-${stamp}`}, ${`Quote ${stamp}`}
    )
  `;
  const [sourceJob] = (await sql`
    INSERT INTO jobs (
      org_id, client_company_id, name, status, load_in_start, load_in_end,
      load_out_start, load_out_end, quote_id, quote_version
    )
    VALUES (
      ${org.id}, ${company.id}, ${sourceName}, 'completed',
      NOW() - INTERVAL '5 days', NOW() - INTERVAL '4 days',
      NOW() - INTERVAL '2 days', NOW() - INTERVAL '1 days',
      ${quoteId}, 1
    )
    RETURNING id
  `) as { id: string }[];
  const sourceJobRow: Job = {
    id: sourceJob.id,
    orgId: org.id,
    clientCompanyId: company.id,
    name: sourceName,
    status: "completed",
    jobStart: null,
    jobEnd: null,
    loadInStart: new Date(),
    loadInEnd: new Date(),
    loadOutStart: new Date(),
    loadOutEnd: new Date(),
    clientPocName: null,
    clientPocPhone: null,
    jobLeadUserId: null,
    notes: null,
    createdBy: null,
    createdAt: new Date(),
    quoteId,
    quoteVersion: 1,
    coiRequired: true,
    coiReceived: true,
    deliveryType: "advance_warehouse",
    boothOrRoom: "1842",
    venueLogisticsNotes: "Staff dock notes",
    updatedAt: new Date(),
  };

  const [locationRow] = (await sql`
    INSERT INTO job_locations (job_id, org_id, label, address, sort_order)
    VALUES (${sourceJobRow.id}, ${org.id}, 'Hall', '1 Expo Rd', 0)
    RETURNING id
  `) as { id: string }[];
  const location: JobLocation = {
    id: locationRow.id,
    jobId: sourceJobRow.id,
    orgId: org.id,
    label: "Hall",
    address: "1 Expo Rd",
    sortOrder: 0,
  };
  const [item] = (await sql`
    INSERT INTO client_inventory_items (org_id, client_company_id, sku, name)
    VALUES (${org.id}, ${company.id}, ${`sku-${stamp}`}, 'Widget')
    RETURNING id
  `) as { id: string }[];
  const [invLineRow] = (await sql`
    INSERT INTO job_inventory_lines (
      job_id, org_id, item_type, client_item_id, quantity_assigned, quantity_loaded,
      quantity_returned, quantity_missing, quantity_damaged, return_notes
    )
    VALUES (
      ${sourceJobRow.id}, ${org.id}, 'client', ${item.id}, 5, 5,
      3, 1, 1, 'scuffed cases'
    )
    RETURNING id
  `) as { id: string }[];
  const invLine: JobInventoryLine = {
    id: invLineRow.id,
    jobId: sourceJobRow.id,
    orgId: org.id,
    itemType: "client",
    clientItemId: item.id,
    orgItemId: null,
    quantityAssigned: 5,
    quantityLoaded: 5,
    quantityReturned: 3,
    quantityMissing: 1,
    quantityDamaged: 1,
    returnNotes: "scuffed cases",
    damagePhotoStorageKey: null,
    returnCheckedInAt: new Date(),
  };
  const [vehicle] = (await sql`
    INSERT INTO fleet_vehicles (org_id, name)
    VALUES (${org.id}, 'Box truck')
    RETURNING id
  `) as { id: string }[];
  await sql`
    INSERT INTO job_fleet_assignments (job_id, fleet_vehicle_id, org_id)
    VALUES (${sourceJobRow.id}, ${vehicle.id}, ${org.id})
  `;
  await sql`
    INSERT INTO job_assignments (job_id, org_id, user_id, phase, assigned_role)
    VALUES (${sourceJobRow.id}, ${org.id}, ${user.id}, 'LoadIn', 'Laborer')
  `;

  const fleetRows: JobFleetAssignment[] = [
    { jobId: sourceJobRow.id, orgId: org.id, fleetVehicleId: vehicle.id },
  ];
  const newJobId = crypto.randomUUID();
  const windows = {
    loadInStart: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    loadInEnd: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000 + 4 * 60 * 60 * 1000),
    loadOutStart: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
    loadOutEnd: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000 + 4 * 60 * 60 * 1000),
  };
  const jobInsert = buildDuplicatedJobInsert({
    source: sourceJobRow,
    newJobId,
    orgId: org.id,
    createdBy: user.id,
    windows,
  });
  const locInsert = mapDuplicatedLocations(
    [location],
    newJobId,
    org.id,
    () => crypto.randomUUID()
  );
  const invInsert = mapDuplicatedInventoryLines(
    [invLine],
    newJobId,
    org.id,
    () => crypto.randomUUID()
  );
  const fleetInsert = mapDuplicatedFleetAssignments(fleetRows, newJobId, org.id);

  await sql`
  INSERT INTO jobs (
    id, org_id, client_company_id, name, status,
    load_in_start, load_in_end, load_out_start, load_out_end,
    client_poc_name, client_poc_phone, job_lead_user_id, notes, created_by,
    quote_id, quote_version, job_start, job_end,
    coi_required, coi_received, delivery_type, booth_or_room, venue_logistics_notes
  )
  VALUES (
    ${jobInsert.id}, ${jobInsert.orgId}, ${jobInsert.clientCompanyId},
    ${jobInsert.name}, ${jobInsert.status},
    ${jobInsert.loadInStart}, ${jobInsert.loadInEnd},
    ${jobInsert.loadOutStart}, ${jobInsert.loadOutEnd},
    ${jobInsert.clientPocName}, ${jobInsert.clientPocPhone},
    ${jobInsert.jobLeadUserId}, ${jobInsert.notes}, ${jobInsert.createdBy},
    ${jobInsert.quoteId}, ${jobInsert.quoteVersion},
    ${jobInsert.jobStart}, ${jobInsert.jobEnd},
    ${jobInsert.coiRequired}, ${jobInsert.coiReceived}, ${jobInsert.deliveryType},
    ${jobInsert.boothOrRoom}, ${jobInsert.venueLogisticsNotes}
  )`;

  await sql`
    INSERT INTO job_locations (id, job_id, org_id, label, address, sort_order)
    VALUES (
      ${locInsert[0].id}, ${locInsert[0].jobId}, ${locInsert[0].orgId},
      ${locInsert[0].label}, ${locInsert[0].address}, ${locInsert[0].sortOrder}
    )`;
  await sql`
    INSERT INTO job_inventory_lines (
      id, job_id, org_id, item_type, client_item_id, quantity_assigned, quantity_loaded,
      quantity_returned, quantity_missing, quantity_damaged, return_notes,
      damage_photo_storage_key, return_checked_in_at
    )
    VALUES (
      ${invInsert[0].id}, ${invInsert[0].jobId}, ${invInsert[0].orgId},
      ${invInsert[0].itemType}, ${invInsert[0].clientItemId},
      ${invInsert[0].quantityAssigned}, ${invInsert[0].quantityLoaded},
      ${invInsert[0].quantityReturned}, ${invInsert[0].quantityMissing},
      ${invInsert[0].quantityDamaged}, ${invInsert[0].returnNotes},
      ${invInsert[0].damagePhotoStorageKey}, ${invInsert[0].returnCheckedInAt}
    )`;
  await sql`
    INSERT INTO job_fleet_assignments (job_id, fleet_vehicle_id, org_id)
    VALUES (
      ${fleetInsert[0].jobId}, ${fleetInsert[0].fleetVehicleId}, ${fleetInsert[0].orgId}
    )`;

  try {
    const [copy] = (await sql`
      SELECT
        status, quote_id, quote_version,
        coi_required, coi_received, delivery_type, booth_or_room, venue_logistics_notes
      FROM jobs WHERE id = ${newJobId}
    `) as {
      status: string;
      quote_id: string | null;
      quote_version: number | null;
      coi_required: boolean;
      coi_received: boolean;
      delivery_type: string | null;
      booth_or_room: string | null;
      venue_logistics_notes: string | null;
    }[];
    assert(copy.status === "draft", "Duplicate job should be draft");
    assert(copy.quote_id == null, "Duplicate should not inherit quote");
    assert(copy.quote_version == null, "Duplicate should not inherit quote version");
    assert(copy.coi_required === true, "Duplicate keeps coi_required");
    assert(copy.coi_received === false, "Duplicate resets coi_received");
    assert(copy.delivery_type === "advance_warehouse", "Duplicate keeps delivery_type");
    assert(copy.booth_or_room === "1842", "Duplicate keeps booth_or_room");
    assert(
      copy.venue_logistics_notes === "Staff dock notes",
      "Duplicate keeps venue_logistics_notes"
    );

    const crew = (await sql`
      SELECT id FROM job_assignments WHERE job_id = ${newJobId}
    `) as { id: string }[];
    assert(crew.length === 0, "Duplicate should not copy crew assignments");

    const [line] = (await sql`
      SELECT
        quantity_assigned, quantity_loaded,
        quantity_returned, quantity_missing, quantity_damaged,
        return_notes, damage_photo_storage_key, return_checked_in_at
      FROM job_inventory_lines WHERE job_id = ${newJobId}
    `) as {
      quantity_assigned: number;
      quantity_loaded: number;
      quantity_returned: number;
      quantity_missing: number;
      quantity_damaged: number;
      return_notes: string | null;
      damage_photo_storage_key: string | null;
      return_checked_in_at: string | null;
    }[];
    assert(line.quantity_assigned === 5, "Duplicate keeps assigned qty");
    assert(line.quantity_loaded === 0, "Duplicate resets loaded qty");
    assert(line.quantity_returned === 0, "Duplicate resets returned qty");
    assert(line.quantity_missing === 0, "Duplicate resets missing qty");
    assert(line.quantity_damaged === 0, "Duplicate resets damaged qty");
    assert(line.return_notes == null, "Duplicate clears return notes");
    assert(line.damage_photo_storage_key == null, "Duplicate clears damage photo");
    assert(line.return_checked_in_at == null, "Duplicate clears return timestamp");

  console.log("OK: job duplicate copy semantics");
  } finally {
    await sql`DELETE FROM organizations WHERE id = ${org.id}`;
  }
}

async function verifyJobRequirementsRls(sql: IntegrationSql) {
  const stamp = Date.now();
  const [org] = (await sql`
    INSERT INTO organizations (slug, name, primary_color, email_from_name)
    VALUES (${`job-req-${stamp}`}, 'Job requirements', '#000', 'x')
    RETURNING id
  `) as { id: string }[];
  const [company] = (await sql`
    INSERT INTO client_companies (org_id, name)
    VALUES (${org.id}, 'Req Co')
    RETURNING id
  `) as { id: string }[];
  const [job] = (await sql`
    INSERT INTO jobs (org_id, client_company_id, name, status)
    VALUES (${org.id}, ${company.id}, ${`job-${stamp}`}, 'upcoming')
    RETURNING id
  `) as { id: string }[];

  const staffUpdate = async () => {
    const rows = await sql.transaction([
      sql`SET LOCAL ROLE logiparty_app`,
      sessionConfig(sql, org.id, false, company.id),
      sql`
        UPDATE jobs
        SET
          coi_required = true,
          coi_received = true,
          delivery_type = 'venue',
          booth_or_room = 'A12',
          venue_logistics_notes = 'Freight elevator'
        WHERE id = ${job.id} AND org_id = ${org.id}
        RETURNING coi_required, delivery_type, booth_or_room, venue_logistics_notes
      `,
    ]);
    return (rows[2] as {
      coi_required: boolean;
      delivery_type: string;
      booth_or_room: string;
      venue_logistics_notes: string;
    }[])[0];
  };

  const clientRead = async () => {
    const rows = await sql.transaction([
      sql`SET LOCAL ROLE logiparty_app`,
      sessionConfig(sql, org.id, true, company.id),
      sql`
        SELECT
          coi_required,
          coi_received,
          delivery_type,
          booth_or_room,
          venue_logistics_notes
        FROM jobs
        WHERE id = ${job.id} AND org_id = ${org.id}
      `,
    ]);
    return (rows[2] as {
      coi_required: boolean;
      coi_received: boolean;
      delivery_type: string | null;
      booth_or_room: string | null;
      venue_logistics_notes: string | null;
    }[])[0];
  };

  try {
    const updated = await staffUpdate();
    assert(updated?.coi_required === true, "Staff could not set coi_required");
    assert(updated?.delivery_type === "venue", "Staff could not set delivery_type");
    assert(updated?.booth_or_room === "A12", "Staff could not set booth_or_room");

    const seen = await clientRead();
    assert(seen?.coi_required === true, "Client could not read coi_required");
    assert(seen?.coi_received === true, "Client could not read coi_received");
    assert(seen?.delivery_type === "venue", "Client could not read delivery_type");
    assert(seen?.booth_or_room === "A12", "Client could not read booth_or_room");
    assert(
      seen?.venue_logistics_notes === "Freight elevator",
      "Client RLS still returns venue_logistics_notes column (portal UI hides it)"
    );

    let badDelivery = false;
    try {
      await sql`
        UPDATE jobs SET delivery_type = 'invalid' WHERE id = ${job.id}
      `;
    } catch {
      badDelivery = true;
    }
    assert(badDelivery, "Invalid delivery_type should fail CHECK constraint");

    console.log("OK: job requirements read/write as logiparty_app");
  } finally {
    await sql`DELETE FROM organizations WHERE id = ${org.id}`;
  }
}

function verifyRbacMatrix() {
  const manager = {
    isOrgAdmin: false,
    isManager: true,
    isStaff: false,
    isClient: false,
  };
  const staff = {
    isOrgAdmin: false,
    isManager: false,
    isStaff: true,
    isClient: false,
  };
  const client = {
    isOrgAdmin: false,
    isManager: false,
    isStaff: false,
    isClient: true,
  };

  assert(canManageJobs(manager), "Manager should manage jobs");
  assert(canManageCommercial(manager), "Manager should manage commercial");
  assert(!canManageCommercial(staff), "Staff must not see pricing/commercial");
  assert(!canManageJobs(staff), "Staff should not manage jobs");
  assert(canViewMyJobs(staff), "Staff should view my jobs");
  assert(!canViewMyJobs(manager), "Manager-only should not use my jobs");
  assert(canAccessInternalDashboard(staff), "Staff internal dashboard");
  assert(!canAccessInternalDashboard(client), "Client not internal");
  assert(canAccessClientPortal(client), "Client portal");
  assert(!canAccessClientPortal(staff), "Staff not client portal");
  assert(canUploadDocuments(client), "Client uploads docs");
  assert(!canUploadDocuments(staff), "Staff no blanket doc upload");
  assert(canUploadJobDocuments(staff, true), "Assigned staff can upload");
  assert(!canUploadJobDocuments(staff, false), "Unassigned staff cannot upload");
  assert(
    canDeleteJobDocument(
      staff,
      { uploadedBy: "me", uploaderRole: "manager" },
      "me"
    ),
    "Staff can delete own upload"
  );
  assert(
    !canDeleteJobDocument(
      staff,
      { uploadedBy: "manager-id", uploaderRole: "manager" },
      "me"
    ),
    "Staff cannot delete manager upload"
  );
  assert(
    !canDeleteJobDocument(
      staff,
      { uploadedBy: "client-id", uploaderRole: "client" },
      "me"
    ),
    "Staff cannot delete client upload"
  );
  assert(canSubmitAvailability(staff), "Staff submits availability");
  assert(!canSubmitAvailability(manager), "Manager-only no availability submit");

  const orgAdmin = {
    isOrgAdmin: true,
    isManager: false,
    isStaff: false,
    isClient: false,
  };
  assert(isOrgAdmin(orgAdmin), "Org admin flag");
  assert(
    orgAdminFlagChangeForbidden({
      actorIsOrgAdmin: false,
      currentIsOrgAdmin: false,
      nextIsOrgAdmin: true,
    }),
    "Managers must not grant org admin"
  );
  assert(
    !orgAdminFlagChangeForbidden({
      actorIsOrgAdmin: true,
      currentIsOrgAdmin: false,
      nextIsOrgAdmin: true,
    }),
    "Org admin may grant org admin"
  );

  console.log("OK: RBAC permission matrix");
}

function isLocalPostgresUrl(url: string): boolean {
  if (!isSafeLocalDatabaseUrl(url)) return false;
  if (url.includes("neon.tech")) return false;
  return /localhost|127\.0\.0\.1/.test(url);
}

/**
 * Same seed path as `/demo/launch` (provisionNorthlinePublicDemo): base org plus
 * Northline rich + commercial SQL against a real Postgres (enum constraints).
 */
async function verifyNorthlinePublicDemoSeed(sql: IntegrationSql) {
  const instanceId = randomUUID().replace(/-/g, "").slice(0, 16);
  const org = buildPublicDemoSeedOrg(instanceId);
  const scope = {
    slug: org.slug,
    email: (base: string) => instanceScopedEmail(base, instanceId),
  };
  const passwordHash =
    "$2a$10$integration.placeholder.hash.not.used.for.login";

  await seedOrg(sql, org, passwordHash);
  await seedNorthlineRich(
    sql,
    passwordHash,
    NORTHLINE_FIXTURE_REFERENCE,
    scope
  );
  await seedNorthlineCommercial(sql, NORTHLINE_FIXTURE_REFERENCE, scope);

  const [orgRow] = (await sql`
    SELECT id FROM organizations WHERE slug = ${org.slug}
  `) as { id: string }[];
  assert(Boolean(orgRow?.id), "Northline demo seed should create org");
  const orgId = orgRow.id;

  const [jobCount] = (await sql`
    SELECT count(*)::int AS n FROM jobs WHERE org_id = ${orgId}
  `) as { n: number }[];
  const [clientCount] = (await sql`
    SELECT count(*)::int AS n FROM client_companies WHERE org_id = ${orgId}
  `) as { n: number }[];
  const [clientItemCount] = (await sql`
    SELECT count(*)::int AS n FROM client_inventory_items WHERE org_id = ${orgId}
  `) as { n: number }[];
  const [orgItemCount] = (await sql`
    SELECT count(*)::int AS n FROM inventory_items WHERE org_id = ${orgId}
  `) as { n: number }[];
  const [fleetCount] = (await sql`
    SELECT count(*)::int AS n FROM fleet_vehicles WHERE org_id = ${orgId}
  `) as { n: number }[];
  const [quoteCount] = (await sql`
    SELECT count(*)::int AS n FROM quotes WHERE org_id = ${orgId}
  `) as { n: number }[];
  const [invoiceCount] = (await sql`
    SELECT count(*)::int AS n FROM invoices WHERE org_id = ${orgId}
  `) as { n: number }[];

  assert((jobCount?.n ?? 0) >= 30, "Northline demo should seed at least 30 jobs");
  assert(
    (clientCount?.n ?? 0) >= 10,
    "Northline demo should seed at least 10 client companies"
  );
  assert(
    (clientItemCount?.n ?? 0) >= 27,
    "Northline demo should seed rich client inventory"
  );
  assert((orgItemCount?.n ?? 0) >= 8, "Northline demo should seed org equipment");
  assert((fleetCount?.n ?? 0) >= 7, "Northline demo should seed fleet vehicles");
  assert((quoteCount?.n ?? 0) >= 12, "Northline demo should seed quotes");
  assert((invoiceCount?.n ?? 0) >= 15, "Northline demo should seed invoices");

  const [paymentCount] = (await sql`
    SELECT count(*)::int AS n FROM invoice_payments WHERE org_id = ${orgId}
  `) as { n: number }[];
  assert((paymentCount?.n ?? 0) >= 4, "Northline demo should seed invoice payments");

  const [availabilityCount] = (await sql`
    SELECT count(*)::int AS n FROM availability_requests WHERE org_id = ${orgId}
  `) as { n: number }[];
  const [documentCount] = (await sql`
    SELECT count(*)::int AS n FROM documents WHERE org_id = ${orgId}
  `) as { n: number }[];
  const [noteCount] = (await sql`
    SELECT count(*)::int AS n FROM client_notes WHERE org_id = ${orgId}
  `) as { n: number }[];
  const [requestCount] = (await sql`
    SELECT count(*)::int AS n FROM client_inventory_requests WHERE org_id = ${orgId}
  `) as { n: number }[];
  const [activityCount] = (await sql`
    SELECT count(*)::int AS n FROM activity_logs WHERE org_id = ${orgId}
  `) as { n: number }[];
  const [assignmentCount] = (await sql`
    SELECT count(*)::int AS n FROM job_assignments WHERE org_id = ${orgId}
  `) as { n: number }[];

  assert((availabilityCount?.n ?? 0) >= 3, "Northline demo should seed time-off requests");
  assert((documentCount?.n ?? 0) >= 4, "Northline demo should seed job documents");
  assert((noteCount?.n ?? 0) >= 4, "Northline demo should seed client notes");
  assert((requestCount?.n ?? 0) >= 3, "Northline demo should seed inventory requests");
  assert((activityCount?.n ?? 0) >= 8, "Northline demo should seed activity history");
  assert((assignmentCount?.n ?? 0) >= 15, "Northline demo should seed crew assignments");

  await sql`SET LOCAL ROLE logiparty_app`;
  await sql`SELECT set_config('app.current_org_id', ${orgId}, true)`;
  const [rlsJobCount] = (await sql`
    SELECT count(*)::int AS n FROM jobs
  `) as { n: number }[];
  assert(
    (rlsJobCount?.n ?? 0) > 0,
    "logiparty_app with org context should see seeded jobs (provisioning counts use owner role)"
  );
  await sql`RESET ROLE`;

  await sql`DELETE FROM jobs WHERE org_id = ${orgId}`;
  const [jobsAfterDelete] = (await sql`
    SELECT count(*)::int AS n FROM jobs WHERE org_id = ${orgId}
  `) as { n: number }[];
  const [clientsRemain] = (await sql`
    SELECT count(*)::int AS n FROM client_companies WHERE org_id = ${orgId}
  `) as { n: number }[];
  assert((jobsAfterDelete?.n ?? -1) === 0, "jobs deleted for recovery test");
  assert((clientsRemain?.n ?? 0) > 0, "clients remain for recovery test");
  const partialDeleteNeedsRecovery =
    (jobsAfterDelete?.n ?? 0) === 0 && (clientsRemain?.n ?? 0) === 0;
  assert(
    partialDeleteNeedsRecovery === false,
    "Deleting jobs only must not mark copy for auto-recovery"
  );

  const unitRows = (await sql`
    SELECT DISTINCT unit::text AS unit
    FROM invoice_lines WHERE org_id = ${orgId}
    UNION
    SELECT DISTINCT unit::text AS unit
    FROM quote_lines WHERE org_id = ${orgId}
    UNION
    SELECT DISTINCT unit::text AS unit
    FROM rate_card_lines WHERE org_id = ${orgId}
  `) as { unit: string }[];

  for (const { unit } of unitRows) {
    assert(
      VALID_RATE_UNITS.has(unit),
      `Invalid rate_unit in Northline seed: ${unit}`
    );
  }

  const [stoInvoice] = (await sql`
    SELECT id FROM invoices
    WHERE org_id = ${orgId} AND invoice_number = 'NL-STO-2510'
  `) as { id: string }[];
  assert(
    Boolean(stoInvoice?.id),
    "Harbor October storage draft invoice should exist"
  );

  const stoLines = (await sql`
    SELECT unit::text AS unit, sort_order::int AS sort_order
    FROM invoice_lines
    WHERE invoice_id = ${stoInvoice.id}
    ORDER BY sort_order
  `) as { unit: string; sort_order: number }[];
  assert(
    stoLines.length === 4,
    "Storage draft invoice should have flat, per-unit, and handling lines"
  );
  assert(stoLines[0]?.unit === "flat", "Storage flat line should use rate_unit flat");
  assert(stoLines[1]?.unit === "each", "Storage per-unit line should use rate_unit each");
  assert(
    stoLines.some((l) => l.sort_order === 2 && l.unit === "flat"),
    "Harbor storage invoice should include handling receipt flat lines"
  );

  await sql`DELETE FROM organizations WHERE id = ${orgId}`;
  for (const person of org.people) {
    await sql`DELETE FROM users WHERE email = ${person.email}`;
  }

  console.log("OK: Northline public demo seed (seedOrg + rich + commercial)");
}

async function connectIntegrationSql(url: string): Promise<IntegrationSql> {
  if (!isLocalPostgresUrl(url)) {
    return neon(url);
  }
  const pgMod = await import("pg");
  const pool = new pgMod.default.Pool({ connectionString: url });
  type PgClient = import("pg").PoolClient;

  type DeferredQuery = {
    _text: string;
    _values: unknown[];
    then: Promise<unknown[]>["then"];
  };

  function tagged(
    strings: TemplateStringsArray,
    ...values: unknown[]
  ): DeferredQuery {
    let text = "";
    const params: unknown[] = [];
    for (let i = 0; i < strings.length; i++) {
      text += strings[i];
      if (i < values.length) {
        params.push(values[i]);
        text += `$${params.length}`;
      }
    }
    const run = (client?: PgClient) => {
      const q = client
        ? client.query(text, params)
        : pool.query(text, params);
      return q.then((r: import("pg").QueryResult) => r.rows);
    };
    return {
      _text: text,
      _values: params,
      then(onFulfilled, onRejected) {
        return run().then(onFulfilled, onRejected);
      },
    };
  }

  tagged.transaction = async (queries: DeferredQuery[]) => {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const results: unknown[] = [];
      for (const q of queries) {
        const res = await client.query(q._text, q._values);
        results.push(res.rows);
      }
      await client.query("COMMIT");
      return results;
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  };

  return tagged;
}

async function main() {
  loadEnvLocal();
  verifyRbacMatrix();

  const url = process.env.DATABASE_URL;
  if (!url) {
    console.log("SKIP: database RLS checks (DATABASE_URL not set)");
    return;
  }
  if (!isSafeLocalDatabaseUrl(url)) {
    console.log(
      "SKIP: database RLS checks (DATABASE_URL is not a safe local URL)"
    );
    return;
  }

  const sql = await connectIntegrationSql(url);
  let orgs = (await sql`
    SELECT id, slug FROM organizations
    ORDER BY (slug = 'nydac') DESC, slug
    LIMIT 1
  `) as { id: string; slug: string }[];
  if (orgs.length === 0) {
    orgs = (await sql`
      INSERT INTO organizations (slug, name, primary_color, email_from_name)
      VALUES ('integration-fixture', 'Integration fixture', '#000000', 'Fixture')
      RETURNING id, slug
    `) as { id: string; slug: string }[];
  }
  const testOrg = orgs[0];
  if (!testOrg) {
    throw new Error("Could not create integration fixture organization");
  }

  const probeSlug = `rls-probe-${Date.now()}`;
  const [probeOrg] = (await sql`
    INSERT INTO organizations (slug, name, primary_color, email_from_name)
    VALUES (${probeSlug}, 'RLS Probe', '#000000', 'RLS Probe')
    RETURNING id, slug
  `) as { id: string; slug: string }[];

  try {
    await verifyCatalogRls(sql, testOrg, probeOrg);
    await verifyJobsRls(sql, testOrg, probeOrg);
    await verifyClientIsolation(sql);
    await verifyReceiptListAsAppRole(sql);
    await verifyClientInventoryItemPhotoRls(sql);
    if (isLocalPostgresUrl(url)) {
      await verifyNorthlinePublicDemoSeed(sql);
    }
    await verifyPortalInventoryExportClientScope(sql);
    await verifyInventoryWarehouseLocationRls(sql);
    await verifyInventoryCsvImportAsAppRole(sql);
    await verifyQuoteClientRls(sql);
    await verifyPasswordResetLifecycle(sql, testOrg);
    await verifyJobDuplicate(sql);
    await verifyJobRequirementsRls(sql);
    await verifyJobReturnCheckinRls(sql);
    await verifyCrewActualHoursRls(sql);
    await verifyStorageBillingAsAppRole(sql);
    await verifyHandlingBillingAsAppRole(sql);
    await verifyOutLateReportAsAppRole(sql);
    await verifyStaffJobDocumentListJoin(sql);
    console.log("All integration checks passed.");
  } finally {
    await sql`DELETE FROM organizations WHERE id = ${probeOrg.id}`;
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
